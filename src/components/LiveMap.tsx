import { useEffect, useMemo, useRef, useState, type ComponentType, type Ref } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { WebView, type WebViewProps } from 'react-native-webview';

import type { MapMarker } from '../types';
import { buildMapHtml } from './mapHtml';

const TypedWebView = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebView> }>;

export type LiveMapProps = {
  markers: MapMarker[];
  path?: Array<[number, number]>;
  height?: number;
  mode?: 'driver' | 'fleet';
  onSelect?: (id: string) => void;
  style?: StyleProp<ViewStyle>;
};

export function LiveMap({ markers, path, height = 260, mode = 'fleet', onSelect, style }: LiveMapProps) {
  const webViewRef = useRef<WebView | null>(null);
  const payload = useMemo(
    () => ({ markers, path, mode }),
    [markers, path, mode],
  );
  const [initialHtml] = useState(() =>
    buildMapHtml({
      markers,
      path,
      mode,
    }),
  );

  const sendUpdate = () => {
    const script = `window.updateMapData(${JSON.stringify(payload)}); true;`;
    webViewRef.current?.injectJavaScript(script);
  };

  useEffect(() => {
    sendUpdate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload]);

  return (
    <View style={[styles.wrap, { height }, style]}>
      <TypedWebView
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html: initialHtml }}
        style={styles.webview}
        javaScriptEnabled
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        androidLayerType="hardware"
        onLoadEnd={sendUpdate}
        onMessage={(event) => {
          try {
            const data = JSON.parse(event.nativeEvent.data);
            if (data?.type === 'markerPress' && data.id) onSelect?.(data.id);
          } catch {
            // Telemetri mesajları sessizce yok sayılır.
          }
        }}
      />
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
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});
