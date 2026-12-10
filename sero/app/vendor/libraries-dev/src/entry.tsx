// SERO bridge for libraries.dev (MIT, © Jakub Antalik): Border Beam + Voice Glow
// + (LAB) Thinking Orbs, Liquid Metal (metal-fx), Liquid Gooey move indicator.
// The prototype is plain JS that re-renders with innerHTML, so this bundle
// exposes small imperative helpers that mount the React effects into, or
// around, existing DOM nodes and clean them up when those nodes disappear.
import React, { useLayoutEffect, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { BorderBeam } from './border-beam/BorderBeam';
import { VoiceBeam } from './voice-glow/VoiceBeam';
import { ThinkingOrb } from './thinking-orbs';
import { MetalFx } from './metal-fx';
import { Liquid } from './liquid-gooey';

type Entry = { host: HTMLElement; root: Root; render: (props: any) => void; el?: HTMLElement };
const entries = new Set<Entry>();

/** Moves an existing element into the React tree once, keeping its listeners. */
function Slot({ el, className }: { el: HTMLElement; className: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (ref.current && el.parentNode !== ref.current) ref.current.appendChild(el);
  }, [el]);
  return <div ref={ref} className={className} />;
}

function mount(host: HTMLElement, view: (props: any) => React.ReactElement, props: any): Entry {
  const root = createRoot(host);
  const entry: Entry = {
    host,
    root,
    render: (next) => {
      entry.props = { ...entry.props, ...next };
      root.render(view(entry.props));
    },
  } as Entry & { props?: any };
  (entry as any).props = props;
  flushSync(() => root.render(view(props)));
  entries.add(entry);
  return entry;
}

/** Wraps `el` in a host element and renders `Wrapper` around it. */
function wrap(el: HTMLElement, kind: string, Wrapper: any, props: any): Entry {
  const host = document.createElement('div');
  host.className = `fx-host fx-${kind}`;
  el.parentNode!.insertBefore(host, el);
  const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
  const entry = mount(
    host,
    (p) => (
      <Wrapper borderRadius={radius} {...p}>
        <Slot el={el} className="fx-slot" />
      </Wrapper>
    ),
    props,
  );
  entry.el = el;
  return entry;
}

const SeroFX = {
  beam(el: HTMLElement, props: Record<string, unknown>) {
    return wrap(el, 'beam', BorderBeam, props);
  },
  voice(el: HTMLElement, props: Record<string, unknown>) {
    return wrap(el, 'voice', VoiceBeam, props);
  },
  /** LAB: renders a ThinkingOrb canvas inside `el` (replacing its content). */
  orb(el: HTMLElement, props: Record<string, unknown>) {
    const e = mount(el, (p) => <ThinkingOrb {...p} />, props);
    e.el = el;
    return e;
  },
  /** LAB: liquid-metal ring around `el`. */
  metal(el: HTMLElement, props: Record<string, unknown>) {
    return wrap(el, 'metal', MetalFx, props);
  },
  /** LAB: a liquid (gooey "move") indicator inside `container`. Returns the element to move; the liquid trails it. */
  liquid(container: HTMLElement, props: Record<string, unknown> & { className?: string }) {
    const host = document.createElement('div');
    host.className = 'fx-host fx-liquid';
    container.prepend(host);
    let target: HTMLElement | null = null;
    const { className = 'lq-pill', move, ...rest } = props as any;
    const e = mount(host, (p) => (
      <Liquid {...rest} {...p}>
        <Liquid.Item effect="move" move={move}>
          <div className={className} ref={(n) => { target = n; }} />
        </Liquid.Item>
      </Liquid>
    ), {});
    e.el = container;
    return { entry: e, el: target as unknown as HTMLElement };
  },
  /** Removes the effect around `el` and puts `el` back where the host was. */
  unwrap(el: HTMLElement) {
    for (const e of entries) {
      if (e.el !== el) continue;
      const host = e.host;
      host.parentNode?.insertBefore(el, host);
      e.root.unmount();
      host.remove();
      entries.delete(e);
    }
  },
  /** Unmount effects whose host was removed by an app re-render. */
  sweep() {
    for (const e of entries) {
      if (!e.host.isConnected) {
        e.root.unmount();
        entries.delete(e);
      }
    }
  },
  get count() {
    return entries.size;
  },
};

(window as any).SeroFX = SeroFX;
