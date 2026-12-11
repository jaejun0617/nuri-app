import React from 'react';
import { StyleSheet, TextInput } from 'react-native';
import TestRenderer from 'react-test-renderer';
import { ThemeProvider } from 'styled-components/native';

import { createTheme } from '../src/app/theme/theme';
import RecordCreateScreen from '../src/screens/Records/RecordCreateScreen';
import { SeasonalFormPanel } from '../src/components/records/TimelineFormSurface';
import { usePetStore } from '../src/store/petStore';
import type { RootStackParamList } from '../src/navigation/RootNavigator';
import MedicalRecordFields from '../src/components/records/MedicalRecordFields';

const mockAssureFocusedInputVisible = jest.fn();
const mockScrollTo = jest.fn();
let mockKeyboardVisible = false;
let mockParams: RootStackParamList['RecordCreate'] = { petId: 'pet', initialMainCategory: 'walk' };
const mockNavigation = {
  canGoBack: () => true,
  goBack: jest.fn(),
  navigate: jest.fn(),
};

jest.mock('react-native-keyboard-controller', () => {
  const ReactRuntime = jest.requireActual('react') as typeof React;

  return {
    KeyboardStickyView: 'KeyboardStickyView',
    useReanimatedKeyboardAnimation: () => ({ progress: { value: mockKeyboardVisible ? 1 : 0 } }),
    KeyboardAwareScrollView: ReactRuntime.forwardRef(
      (
        {
          children,
          ...props
        }: React.PropsWithChildren<Record<string, unknown>>,
        ref: React.ForwardedRef<unknown>,
      ) => {
        ReactRuntime.useImperativeHandle(ref, () => ({
          assureFocusedInputVisible: mockAssureFocusedInputVisible,
          scrollTo: mockScrollTo,
        }));
        return ReactRuntime.createElement(
          'KeyboardControllerScrollView',
          props,
          children,
        );
      },
    ),
    KeyboardAvoidingView: ({
      children,
    }: React.PropsWithChildren<Record<string, unknown>>) =>
      ReactRuntime.createElement(ReactRuntime.Fragment, null, children),
    useKeyboardState: (selector: (state: { isVisible: boolean }) => unknown) =>
      selector({ isVisible: mockKeyboardVisible }),
  };
});
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: () => true,
  useNavigation: () => mockNavigation,
  useRoute: () => ({
    params: mockParams,
  }),
  useFocusEffect: (callback: () => void | (() => void)) => {
    const ReactRuntime = jest.requireActual('react') as typeof React;
    ReactRuntime.useEffect(callback, [callback]);
  },
}));
jest.mock('@tanstack/react-query', () => ({
  ...jest.requireActual('@tanstack/react-query'),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 24, bottom: 18, left: 0, right: 0 }),
}));
jest.mock('../src/components/records/RecordImageGallery', () => () => null);
jest.mock('../src/store/authStore', () => ({
  useAuthStore: jest.requireActual('zustand').create(() => ({ session: { user: { id: 'qa-owner' } } })),
}));
jest.mock('../src/components/date-picker/DatePickerModal', () => () => null);
jest.mock('../src/components/common/PremiumRewardModal', () => () => null);
jest.mock('../src/components/common/ConfirmDialog', () => () => null);
jest.mock('../src/screens/Records/components/RecordTagModal', () => () => null);
jest.mock('../src/services/local/recordDraft', () => ({
  clearRecordCreateDraft: jest.fn().mockResolvedValue(undefined),
  loadRecordCreateDraft: jest.fn().mockResolvedValue(null),
  saveRecordCreateDraft: jest.fn().mockResolvedValue(undefined),
}));

describe('RecordCreate keyboard visibility contract', () => {
  let renderer: TestRenderer.ReactTestRenderer | undefined;
  const originalPets = usePetStore.getState();
  const originalRequestAnimationFrame = global.requestAnimationFrame;

  beforeEach(() => {
    jest.clearAllMocks();
    mockKeyboardVisible = false;
    mockParams = { petId: 'pet', initialMainCategory: 'walk' };
    global.requestAnimationFrame = callback => {
      callback(0);
      return 1;
    };
    usePetStore.setState({
      pets: [{ id: 'pet', name: 'QA' }],
      selectedPetId: 'pet',
    });
  });

  afterEach(() => {
    if (renderer) {
      TestRenderer.act(() => renderer?.unmount());
    }
    renderer = undefined;
    usePetStore.setState(originalPets);
    global.requestAnimationFrame = originalRequestAnimationFrame;
  });

  it.each(['hospital', 'medicine'] as const)('allows %s records without forcing a condition and keeps the cost field', async kind => {
    mockParams = { petId: 'pet', initialMainCategory: 'health', initialHealthRecordKind: kind };
    await TestRenderer.act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider theme={createTheme('light')}><RecordCreateScreen /></ThemeProvider>,
      );
    });
    if (!renderer) throw new Error('RecordCreateScreen did not mount');
    expect(renderer.root.findByType(MedicalRecordFields).props.value.kind).toBe(kind);
    expect(renderer.root.findAllByType(TextInput).some(input => input.props.keyboardType === 'number-pad')).toBe(true);
    TestRenderer.act(() => renderer?.root.findByProps({ placeholder: '제목을 입력하세요' }).props.onChangeText('진료 기록'));
    expect(renderer.root.findByProps({ testID: 'record-create-submit' }).props.disabled).toBe(false);
    TestRenderer.act(() => {
      const fields = renderer?.root.findByType(MedicalRecordFields);
      fields?.props.onChange({ ...fields.props.value, kind: 'condition' });
    });
    expect(renderer.root.findByProps({ testID: 'record-create-submit' }).props.disabled).toBe(true);
  });

  it('reserves measured save space and uses measured title/body positions', async () => {
    await TestRenderer.act(async () => {
      renderer = TestRenderer.create(
        <ThemeProvider theme={createTheme('light')}>
          <RecordCreateScreen />
        </ThemeProvider>,
      );
    });
    if (!renderer) throw new Error('RecordCreateScreen did not mount');

    const scrollHost = renderer.root.find(
      node => String(node.type) === 'KeyboardControllerScrollView',
    );
    expect(scrollHost.props.keyboardDismissMode).toBe('none');
    expect(scrollHost.props.keyboardShouldPersistTaps).toBe('handled');
    const footer = renderer.root.findAllByProps({ testID: 'record-form-save-footer' })[0];
    TestRenderer.act(() => footer.props.onLayout({ nativeEvent: { layout: { height: 78 } } }));
    expect(scrollHost.props.bottomOffset).toBe(86);
    expect(StyleSheet.flatten(scrollHost.props.contentContainerStyle)).toEqual(
      expect.objectContaining({ paddingBottom: 86 }),
    );

    mockKeyboardVisible = true;
    TestRenderer.act(() => {
      renderer?.root.findByType(SeasonalFormPanel).props.onLayout({ nativeEvent: { layout: { y: 16 } } });
      renderer?.update(
        <ThemeProvider theme={createTheme('light')}>
          <RecordCreateScreen />
        </ThemeProvider>,
      );
    });
    const keyboardOpenScrollHost = renderer.root.find(
      node => String(node.type) === 'KeyboardControllerScrollView',
    );
    TestRenderer.act(() => footer.props.onLayout({ nativeEvent: { layout: { height: 68 } } }));
    expect(
      StyleSheet.flatten(keyboardOpenScrollHost.props.contentContainerStyle),
    ).toEqual(expect.objectContaining({ paddingBottom: 76 }));

    const title = renderer.root.findByProps({
      placeholder: '제목을 입력하세요',
    });
    const body = renderer.root.findByProps({
      placeholder: '오늘의 추억을 남겨주세요',
    });
    const titleInput = title.findByType(TextInput);
    const bodyInput = body.findByType(TextInput);

    TestRenderer.act(() => {
      renderer?.root
        .findByProps({ testID: 'timeline-composer-title-section' })
        .props.onLayout({ nativeEvent: { layout: { y: 480 } } });
      renderer?.root
        .findByProps({ testID: 'timeline-composer-body-section' })
        .props.onLayout({ nativeEvent: { layout: { y: 880 } } });
    });

    TestRenderer.act(() => titleInput.props.onFocus());
    TestRenderer.act(() => bodyInput.props.onFocus());

    expect(mockScrollTo).toHaveBeenNthCalledWith(1, {
      x: 0,
      y: 480,
      animated: true,
    });
    expect(mockScrollTo).toHaveBeenNthCalledWith(2, {
      x: 0,
      y: 880,
      animated: true,
    });
    expect(mockAssureFocusedInputVisible).not.toHaveBeenCalled();
  });
});
