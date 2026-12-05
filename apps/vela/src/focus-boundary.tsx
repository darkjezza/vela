import { useEffect, useRef, type ComponentProps, type ComponentType, type Ref } from 'react';
import { Platform, TVFocusGuideView, View, type ViewProps } from 'react-native';
import { tvFocus } from '@vela/skin/src/tv-focus';

type Focusable = { requestTVFocus(): void; setDestinations?(destinations: never[]): void };
// RN's generated TV guide declarations omit the ref that its implementation forwards.
const NativeFocusGuide = TVFocusGuideView as ComponentType<ComponentProps<typeof TVFocusGuideView> & { ref?: Ref<Focusable> }>;

type Props = Omit<ViewProps, 'safePadding'> & {
  active: boolean;
  enterWhenReady?: boolean;
  /** Non-tvOS TV hosts: the boundary is a guide that is entered (a page or modal). Off, keeps a plain view. */
  entered?: boolean;
};

/** pointerEvents only gates touch: a covered route must also leave the TV focus engine. On tvOS a
 * plain view stays focusable whatever its pointerEvents (react-native-tvos answers YES to
 * isUserInteractionEnabled for any view but a focus guide), so a covered home or title page kept
 * the remote's presses under the page or player above it. A focus guide that is not focusable takes
 * its whole subtree out; an active route is a plain view again (see below), so its own focus
 * requests stand. */
export function FocusBoundary({ active, enterWhenReady = false, entered: guided = true, ...props }: Props) {
  const guide = useRef<Focusable>(null);
  const entered = useRef(false);
  const mode = tvFocus();
  const appleTV = mode === 'system';
  const guidedTV = mode === 'guided';
  useEffect(() => {
    if (!guidedTV || !active || !enterWhenReady || entered.current) return;
    // A slow catalogue response can outlive the skin's opening-focus window. Blocking the
    // covered route does not clear its already focused child; explicitly enter the new guide.
    // Do this once: Back must restore the opener, rather than restarting at the first control.
    const frame = requestAnimationFrame(() => {
      entered.current = true;
      guide.current?.requestTVFocus();
    });
    return () => cancelAnimationFrame(frame);
  }, [guidedTV, active, enterWhenReady]);
  // tvOS: a covered route's guide is a UIFocusGuide that is not selectable, which takes its whole
  // subtree out of the focus engine. Uncovered, react-native-tvos drops the guide only when the view
  // is laid out again (handleFocusGuide runs from updateLayoutMetrics, not from a prop change), so
  // a page that came back the same size kept refusing focus: after See all or search, Back put
  // focus on the opener and no press could leave it. Clearing the destinations removes the guide.
  useEffect(() => {
    if (!appleTV || !active) return;
    guide.current?.setDestinations?.([]);
  }, [appleTV, active]);
  // Fabric can flatten a plain View with pointerEvents="auto", but keeps one with
  // pointerEvents="none". Keep the route's native parent stable as screens cover and uncover it.
  const common = { ...props, collapsable: false, pointerEvents: active ? 'auto' as const : 'none' as const };
  if (mode === 'none') return <View {...common} />;
  if (guidedTV) {
    if (Platform.OS === 'web') return <WebFocusGuide active={active} enterWhenReady={enterWhenReady} {...common} />;
    return guided ? <NativeFocusGuide ref={guide} autoFocus {...common} focusable={active} /> : <View {...common} />;
  }
  return <NativeFocusGuide ref={guide} {...common} focusable={active ? undefined : false} />;
}

/** The DOM half of a guided boundary (a webview has no native focus guide): an inactive
 * route leaves tab order and the nav engine's candidates (`inert`, and aria-hidden for
 * engines without it), and a route that asked to be entered focuses its first control
 * once mounted — the DOM answer to `requestTVFocus`. */
function WebFocusGuide({ active, enterWhenReady, ...props }: ViewProps & { active: boolean; enterWhenReady?: boolean }) {
  const node = useRef<HTMLElement | null>(null);
  const entered = useRef(false);
  useEffect(() => {
    const el = node.current;
    if (!el) return;
    if (active) el.removeAttribute('inert'); else el.setAttribute('inert', '');
  }, [active]);
  useEffect(() => {
    // Once, as the native guide's requestTVFocus: Back must restore the opener,
    // not restart a returned-to route at its first control.
    if (!active || !enterWhenReady || entered.current) return;
    const frame = requestAnimationFrame(() => {
      entered.current = true;
      const target = node.current?.querySelector<HTMLElement>(
        'button,[role="button"],[role="link"],a[href],input,select,textarea,[tabindex="0"],[data-tv-focusable]');
      target?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [active, enterWhenReady]);
  return <View ref={node as never} accessibilityElementsHidden={!active} {...props} />;
}
