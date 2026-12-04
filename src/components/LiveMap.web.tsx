import { createElement, useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { MapMarker } from '../types';
import { buildMapHtml } from './mapHtml';

export type LiveMapProps = {
  markers: MapMarker[];
  path?: Array<[number, number]>;
  height?: number;
  mode?: 'driver' | 'fleet';
  onSelect?: (id: string) => void;
  style?: StyleProp<ViewStyle>;
};

export function LiveMap({ markers, path, height = 260, mode = 'fleet', style }: LiveMapProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const html = useMemo(() => buildMapHtml({ markers, path, mode }), [markers, path, mode]);
  const payload = useMemo(() => ({ markers, path, mode }), [markers, path, mode]);

  useEffect(() => {
    const frame = iframeRef.current;
    if (!frame?.contentWindow) return;
    frame.contentWindow.postMessage({ type: 'seferi:update', payload }, '*');
  }, [payload]);

  return (
    <View style={[styles.wrap, { height }, style]}>
      {createElement('iframe', {
        ref: iframeRef,
        title: 'Seferî canlı filo haritası',
        srcDoc: html,
        onLoad: () => {
          iframeRef.current?.contentWindow?.postMessage({ type: 'seferi:update', payload }, '*');
        },
        style: {
          width: '100%',
          height: '100%',
          border: '0',
          display: 'block',
          backgroundColor: '#DDF8FC',
        },
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#DDF8FC',
  },
});
