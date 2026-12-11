import React, { createContext, useContext } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import AppText from '../../app/ui/AppText';
import Feather from '../icons/NuriFeatherIcon';
import type CtaButton from '../../app/ui/CtaButton';
import { TIMELINE_DESIGN as C, TIMELINE_TYPE as T } from '../../theme/timelineDesign';
import { LAVENDER_CTA } from '../../app/theme/tokens/productAccent';
import { DESTRUCTIVE_CTA, NOTICE_CTA } from '../../app/theme/ctaPalette';
import LavenderCtaFill from '../../app/ui/LavenderCtaFill';

const TextColor = createContext<string>(C.surface);
type Props = React.ComponentProps<typeof CtaButton>;
/** Scoped palette avoids the global season CTA override, including loading/pressed. */
export default function TimelineButton({ role, variant, loading=false, disabled=false, style, children, onPress, accessibilityState, activeOpacity: _opacity, compact: _compact, visuallyHidden=false, ...rest }: Props) {
  const blocked=disabled || loading || role==='disabled';
  const secondary=role==='neutral' || role==='primarySubtle';
  const danger=role==='destructiveEntry'||role==='destructiveConfirm';
  const lavender = role === 'primary' || role === 'primarySubtle';
  const illustrated = variant === 'notice';
  const dangerPalette = illustrated ? NOTICE_CTA.danger : DESTRUCTIVE_CTA;
  const text = blocked ? C.disabledText : danger ? dangerPalette.text : lavender ? LAVENDER_CTA.text : secondary ? illustrated ? NOTICE_CTA.neutral.text : C.primary : C.surface;
  const background = (pressed: boolean) => blocked ? C.disabled : danger
    ? (pressed ? dangerPalette.pressed : dangerPalette.background) : lavender
    ? (pressed ? LAVENDER_CTA.pressed : LAVENDER_CTA.background) : secondary
    ? (illustrated ? (pressed ? NOTICE_CTA.neutral.pressed : NOTICE_CTA.neutral.background) : C.selected)
    : (pressed ? C.pressed : C.primary);
  return <Pressable {...rest} accessibilityRole="button" disabled={blocked} onPress={onPress}
    accessibilityState={{ ...accessibilityState, disabled: blocked, busy: loading }}
    style={({pressed})=>[s.button,typeof style==='function'?style({pressed}):style,{ backgroundColor:background(pressed),opacity:visuallyHidden?0:1 }]}>
    {({pressed}) => <TextColor.Provider value={text}>
      {lavender && !blocked ? <LavenderCtaFill pressed={pressed} radius={StyleSheet.flatten(typeof style==='function'?style({pressed}):style)?.borderRadius ?? 10} /> : null}
      {loading && <ActivityIndicator color={text} size="small" accessibilityLabel="저장 중" />}
      {typeof children==='function'?children({ background:background(pressed),border:!blocked && lavender ? LAVENDER_CTA.border : background(pressed),text }):children}
    </TextColor.Provider>}
  </Pressable>;
}
export function CtaText({style,...props}:React.ComponentProps<typeof AppText>) {
  const color=useContext(TextColor);
  return <AppText {...props} styleOverridesPreset color={color} style={[T.button,style,{color}]} />;
}
export function CtaIcon(props:React.ComponentProps<typeof Feather>) {
  return <Feather {...props} color={useContext(TextColor)} />;
}
const s=StyleSheet.create({button:{ minHeight:48,paddingHorizontal:16,paddingVertical:12,borderRadius:10,alignItems:'center',justifyContent:'center',gap:6 }});
