import { APP_HEADER } from '../../components/navigation/headerAppearance';
import { StyleSheet } from 'react-native';
import { PRODUCT_CANVAS_COLOR } from '../../app/theme/tokens/colors';

const TEXT = '#0B1220';
const MUTED = '#556070';
const BG = PRODUCT_CANVAS_COLOR;
const SURFACE = 'rgba(255,255,255,0.7)';
const BORDER = 'rgba(0,0,0,0.06)';
const BRAND = '#263445';
const SELECTED_COLOR_INK = '#6548B8';

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  scroll: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 32,
  },

  header: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'transparent',
  },
  headerSideSlot: {
    width: 56,
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  balancedHeaderSlot: {
    width: APP_HEADER.targetSize,
  },
  headerBackButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',

     ...APP_HEADER.title },
  headerDoneBtn: {
    minWidth: 44,
    height: 34,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  headerDoneText: {
    color: BRAND,
    fontWeight: '900',
  },

  card: {
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: 'transparent',
    borderColor: BORDER,
  },
  label: {
    marginTop: 12,
    marginBottom: 8,
    color: MUTED,
    fontWeight: '800',
  },
  input: {
    height: 48,
    borderRadius: 8,
    paddingHorizontal: 12,
    color: TEXT,
    backgroundColor: 'rgba(255,255,255,0.66)',
    borderWidth: 1,
    borderColor: 'rgba(109,106,248,0.08)',
  },
  pickerField: {
    height: 48,
    borderRadius: 8,
    paddingHorizontal: 14,
    backgroundColor: '#F7F8FC',
    borderWidth: 1,
    borderColor: 'rgba(109,106,248,0.08)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  largeTextPickerField: {
    height: undefined,
    minHeight: 48,
    paddingVertical: 8,
  },
  pickerFieldDisabled: {
    opacity: 0.55,
  },
  pickerFieldText: {
    color: TEXT,
    fontWeight: '700',
  },
  pickerTextStack: {
    flex: 1,
    gap: 2,
  },
  pickerFieldSubText: {
    color: MUTED,
    fontWeight: '700',
  },
  pickerFieldTextDisabled: {
    color: MUTED,
  },
  textarea: {
    height: 110,
    textAlignVertical: 'top',
    paddingTop: 14,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
  },
  stackedTimeRow: { flexDirection: 'column', alignItems: 'stretch' },
  separateDayChip: { alignSelf: 'flex-start' },
  timeCol: {
    flex: 1,
  },
  allDayChip: {
    height: 48,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F3F9',
  },
  allDayChipActive: {
    backgroundColor: 'rgba(109,106,248,0.12)',
  },
  allDayChipText: {
    color: MUTED,
    fontWeight: '800',
  },
  allDayChipTextActive: {
    color: BRAND,
  },

  optionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 8,
    marginHorizontal: -4,
  },
  optionSlot: { width: '50%', paddingHorizontal: 4 },
  editOptionGridSlot: { width: '25%', paddingHorizontal: 4 },
  editOptionGridChip: { paddingHorizontal: 4 },
  editOptionGridLabel: { textAlign: 'center' },
  editCategoryGridChip: { flexDirection: 'column', gap: 3 },
  optionChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#F7F8FC',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.04)',
  },
  optionChipActive: {
    backgroundColor: 'rgba(109,106,248,0.10)',
    borderColor: 'rgba(109,106,248,0.18)',
  },
  optionChipText: {
    color: MUTED,
    fontWeight: '800',
    minWidth: 0,
    flexShrink: 1,
  },
  optionChipTextActive: {
    color: BRAND,
  },
  helperText: {
    marginTop: 8,
    color: MUTED,
    lineHeight: 18,
  },
  inlineFieldCard: {
    marginTop: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(109,106,248,0.08)',
    backgroundColor: '#F7F8FC',
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 8,
  },
  inlineFieldLabel: {
    color: MUTED,
    fontWeight: '800',
  },
  inlineInput: {
    height: 44,
    borderRadius: 8,
    paddingHorizontal: 14,
    color: TEXT,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(109,106,248,0.08)',
  },

  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 8,
    justifyContent: 'space-between',
  },
  iconCard: {
    width: '18%',
    minHeight: 60,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F7F8FC',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.04)',
  },
  iconCardActive: {
    backgroundColor: 'rgba(109,106,248,0.10)',
    borderColor: 'rgba(109,106,248,0.18)',
  },
  iconLabel: {
    color: MUTED,
    fontWeight: '700',
    fontSize: 10,
  },
  iconLabelActive: {
    color: BRAND,
  },

  colorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  colorItem: {
    alignItems: 'center',
    gap: 6,
  },
  createColorItem: {
    minHeight: 48,
    gap: 4,
  },
  colorRing: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorRingActive: {
    backgroundColor: '#FFFFFF',
    borderColor: SELECTED_COLOR_INK,
  },
  colorDot: {
    width: 24,
    height: 24,
    borderRadius: 999,
  },
  colorDotActive: {
    borderWidth: 3,
    borderColor: '#DAD8FF',
  },
  colorLabel: {
    color: MUTED,
    fontWeight: '700',
  },
  colorLabelActive: { color: SELECTED_COLOR_INK },

  primaryBtn: {
    height: 52,
    borderRadius: 8,
    backgroundColor: BRAND,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 15,
    lineHeight: 22,
  },
  bottomSubmitBtn: {
    marginTop: 18,
    height: 52,
    borderRadius: 8,
    backgroundColor: BRAND,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  stickySaveFooter: {
    backgroundColor: BG,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  stickySaveButton: {
    marginTop: 0,
    height: undefined,
    minHeight: 52,
    paddingVertical: 8,
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(11,18,32,0.34)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    backgroundColor: SURFACE,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 28,
    gap: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    color: TEXT,
    fontWeight: '900',
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F2F4FA',
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#F7F8FC',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.04)',
  },
  presetChipText: {
    color: MUTED,
    fontWeight: '800',
  },
  modalInput: {
    height: 48,
    borderRadius: 8,
    paddingHorizontal: 14,
    color: TEXT,
    backgroundColor: '#F7F8FC',
    borderWidth: 1,
    borderColor: 'rgba(109,106,248,0.08)',
  },
  modalConfirmBtn: {
    height: 50,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BRAND,
  },
  modalConfirmText: {
    color: '#FFFFFF',
    fontWeight: '900',
  },
});
