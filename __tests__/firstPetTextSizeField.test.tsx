import React from 'react';
import { TouchableOpacity } from 'react-native';
import Renderer, { act } from 'react-test-renderer';
import { ThemeProvider } from 'styled-components/native';
import { createTheme } from '../src/app/theme/theme';
import FirstPetFontSelectorModal from '../src/components/onboarding/FirstPetFontSelectorModal';
import type { AppTextScale } from '../src/services/local/appTextSize';

it('shows two named size choices independently from the first font-family choice', async () => {
  const selectSize = jest.fn();
  const selectFont = jest.fn();
  const render = (size: AppTextScale, saving = false) => (
    <ThemeProvider theme={createTheme('light')}>
      <FirstPetFontSelectorModal visible selectedMode="jisu" selectedScale={size}
        saving={saving} onSelect={selectFont} onSelectScale={selectSize} onConfirm={jest.fn()} />
    </ThemeProvider>
  );
  let view!: Renderer.ReactTestRenderer;
  await act(async () => { view = Renderer.create(render(1)); });
  const sizes = () => view.root.findAllByType(TouchableOpacity).filter(
    button => button.props.accessibilityLabel?.startsWith('글자 크기 '),
  );
  expect(sizes().map(radio => [radio.props.accessibilityLabel, radio.props.accessibilityState.checked]))
    .toEqual([['글자 크기 기본', true], ['글자 크기 크게', false]]);
  await act(async () => { sizes()[0].props.onPress(); sizes()[1].props.onPress(); });
  expect(selectSize.mock.calls).toEqual([[1.5]]);
  expect(selectFont).not.toHaveBeenCalled();
  await act(async () => view.update(render(1.5, true)));
  expect(sizes().every(radio => radio.props.disabled)).toBe(true);
  expect(sizes()[1].props.accessibilityState.checked).toBe(true);
  await act(async () => view.unmount());
});
