import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  createContext,
  useContext,
  useState,
} from 'react';
import {
  FlatList,
  Keyboard,
  BackHandler,
  KeyboardAvoidingView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PRODUCT_CANVAS_COLOR } from '../../app/theme/tokens/colors';
import { MenuGlassSurface } from '../../components/common/MenuGlassSurface';
import AppText from '../../app/ui/AppText';
import AppTextInput from '../../app/ui/AppTextInput';
import { PRODUCT_ACCENT as accent } from '../../app/theme/tokens/productAccent';
import Feather from '../../components/icons/NuriFeatherIcon';
import {
  customBreedAllowed,
  searchBreeds,
  type BreedChoice,
} from '../../services/pets/breedSearch';
import {
  getPetSpeciesDefinition,
  type PetSpeciesKey,
  type PetSpeciesGroup,
} from '../../services/pets/species';

import { FieldHint, invalidField } from './profileRequirements';

const labels = { dog: '강아지', cat: '고양이', other: '그 외' };
const questions = {
  dog: '어떤 강아지인가요?',
  cat: '어떤 고양이인가요?',
  other: '어떤 동물인가요?',
};
const groups = ['dog', 'cat', 'other'] as const;
type Props = {
  invalid?: boolean;
  onBrowseChange?: (pending: boolean) => void;
  species: PetSpeciesKey;
  detail: string;
  onSelect: (species: PetSpeciesKey, detail: string) => void;
  onVisibilityChange?: (visible: boolean) => void;
};
const keyOf = (item: BreedChoice) => item.species + ':' + item.detail;
const Row = memo(function BreedResultRow({
  item,
  selected,
  onPick,
}: {
  item: BreedChoice;
  selected: boolean;
  onPick: (item: BreedChoice) => void;
}) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={item.label}
      accessibilityState={{ selected }}
      onPress={() => onPick(item)}
      style={[s.row, selected && s.active]}
    >
      <AppText preset="unifiedBody" style={s.flex}>
        {item.label}
      </AppText>
      {selected && <Feather name="check" size={19} color={accent.primary} />}
    </TouchableOpacity>
  );
});
type SearchProps = Pick<Props, 'species' | 'detail'> & {
  group: PetSpeciesGroup;
  onPick: (item: BreedChoice) => void;
  onClose: () => void;
};
const SearchContext = createContext<
  ((screen: SearchProps | null) => void) | null
>(null);

// A sibling of the form shares its Android window, without moving or unmounting the draft.
export function BreedPickerHost({ children }: React.PropsWithChildren) {
  const [screen, setScreen] = useState<SearchProps | null>(null);
  return (
    <SearchContext.Provider value={setScreen}>
      <View style={s.flex}>
        <View
          style={s.flex}
          pointerEvents={screen ? 'none' : 'auto'}
          accessibilityElementsHidden={!!screen}
          importantForAccessibility={screen ? 'no-hide-descendants' : 'auto'}
        >
          {children}
        </View>
        {screen && <Search {...screen} />}
      </View>
    </SearchContext.Provider>
  );
}
function Search({ group, species, detail, onPick, onClose }: SearchProps) {
  const [query, setQuery] = useState('');
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);
  const insets = useSafeAreaInsets();
  const items = useMemo(
    () => searchBreeds(group, query, { species, detail }),
    [group, query, species, detail],
  );
  const renderItem = useCallback(
    ({ item }: { item: BreedChoice }) => (
      <Row
        item={item}
        selected={species === item.species && detail === item.detail}
        onPick={onPick}
      />
    ),
    [species, detail, onPick],
  );
  const customSpecies =
    group === 'dog' ? 'DOG' : group === 'cat' ? 'CAT' : 'OTHER';
  const title = group === 'other' ? '동물 선택' : labels[group] + ' 품종 선택';
  return (
    <KeyboardAvoidingView
      style={StyleSheet.absoluteFill}
      behavior="padding"
      accessibilityViewIsModal
    >
      <View
        style={[
          s.screen,
          { paddingTop: insets.top, paddingBottom: insets.bottom },
        ]}
      >
        <View style={s.header}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="뒤로가기"
            onPress={onClose}
            style={s.back}
          >
            <Feather name="chevron-left" color={accent.ink} size={24} />
          </TouchableOpacity>
          <AppText preset="unifiedTitle" style={s.title}>
            {title}
          </AppText>
          <View style={s.back} />
        </View>
        <View style={s.panel}>
          <MenuGlassSurface radius={16} />
          <View style={s.search}>
            <Feather name="search" size={20} color={accent.muted} />
            <AppTextInput
              autoFocus
              accessibilityLabel="이름 검색"
              placeholderTextColor={accent.muted}
              placeholder={
                group === 'other'
                  ? '동물 이름을 검색해 주세요'
                  : '품종 이름을 검색해 주세요'
              }
              value={query}
              onChangeText={setQuery}
              style={[s.flex, s.text]}
              maxLength={80}
              autoCorrect={false}
              returnKeyType="search"
            />
          </View>
          <AppText preset="unifiedMeta" style={s.caption}>
            {query.trim() ? '검색 결과 ' + items.length + '건' : '가나다순'}
          </AppText>
          <FlatList
            data={items}
            renderItem={renderItem}
            keyExtractor={keyOf}
            keyboardShouldPersistTaps="always"
            ListEmptyComponent={
              <View style={s.empty}>
                <AppText preset="unifiedLabel">일치하는 이름이 없어요</AppText>
                {customBreedAllowed(query) && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    style={s.field}
                    onPress={() =>
                      onPick({
                        species: customSpecies,
                        detail: query.trim(),
                        label: query.trim(),
                      })
                    }
                  >
                    <AppText preset="unifiedLabel">
                      {'‘' + query.trim() + '’으로 선택'}
                    </AppText>
                  </TouchableOpacity>
                )}
              </View>
            }
          />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

export default memo(function BreedPicker({
  invalid = false,
  onBrowseChange,
  species,
  detail,
  onSelect,
  onVisibilityChange,
}: Props) {
  const committedGroup = getPetSpeciesDefinition(species).group;
  const [tab, setTab] = useState<PetSpeciesGroup | null>(null);
  const group = tab ?? committedGroup;
  const show = useContext(SearchContext);
  const close = useCallback(() => {
    Keyboard.dismiss();
    show?.(null);
    setTab(null);
    onBrowseChange?.(false);
    onVisibilityChange?.(false);
  }, [onBrowseChange, onVisibilityChange, show]);
  const pick = useCallback(
    (item: BreedChoice) => {
      onSelect(item.species, item.detail);
      close();
    },
    [close, onSelect],
  );
  const shown =
    group === committedGroup && detail
      ? detail
      : questions[group];
  return (
    <View style={s.controls}>
      <AppText preset="unifiedLabel">반려동물 종류</AppText>
      <View style={s.tabs}>
        {groups.map(key => (
          <TouchableOpacity
            key={key}
            accessibilityRole="tab"
            accessibilityLabel={labels[key]}
            accessibilityState={{ selected: key === group }}
            style={[s.tab, key === group && s.active]}
            onPress={() => {
              Keyboard.dismiss();
              onBrowseChange?.(key !== committedGroup);
              setTab(key);
            }}
          >
            <AppText preset="unifiedLabel">{labels[key]}</AppText>
          </TouchableOpacity>
        ))}
      </View>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={shown}
        style={[s.field, invalid && invalidField]}
        onPress={() => {
          onVisibilityChange?.(true);
          if (!show) throw new Error('BreedPicker requires BreedPickerHost');
          show({ group, species, detail, onClose: close, onPick: pick });
        }}
      >
        <AppText preset="unifiedLabel" style={s.flex}>
          {shown}
        </AppText>
        <Feather name="chevron-right" size={18} color={accent.ink} />
      </TouchableOpacity>
      {invalid && <FieldHint message={group === 'other' ? '동물 종류를 선택해 주세요.' : '품종을 선택하거나 직접 입력해 주세요.'} />}
    </View>
  );
});
const s = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: PRODUCT_CANVAS_COLOR,
    paddingHorizontal: 12,
  },
  title: { flex: 1, textAlign: 'center' },
  controls: { gap: 8 },
  tabs: { flexDirection: 'row', gap: 6 },
  tab: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: accent.border,
  },
  active: { backgroundColor: accent.tint },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: accent.border,
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  back: { width: 44, minHeight: 44, justifyContent: 'center' },
  panel: {
    flex: 1,
    backgroundColor: 'transparent',
    borderRadius: 16,
    padding: 12,
    marginBottom: 8,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: accent.primary,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 46,
  },
  text: { color: accent.ink },
  flex: { flex: 1 },
  caption: { marginVertical: 10, color: accent.muted },
  row: {
    minHeight: 46,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: accent.border,
  },
  empty: { alignItems: 'center', gap: 12, padding: 16 },
});
