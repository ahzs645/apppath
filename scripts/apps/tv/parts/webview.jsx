// A web page in the app. The page's own rules can keep it out of a frame.
import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { unstable_createElement as element } from 'react-native-web';

export const WebView = forwardRef(function WebView(
  { source, style, title, onLoad, onLoadStart, onLoadEnd },
  ref,
) {
  const frame = useRef(null);
  useImperativeHandle(ref, () => ({
    reload: () => frame.current && (frame.current.src = frame.current.src),
    stopLoading() {},
    goBack() {},
    injectJavaScript() {},
  }));
  return element('iframe', {
    ref: frame,
    title: title || 'Web page',
    src: source?.uri,
    srcDoc: source?.html,
    tabIndex: -1,
    onLoad: (event) => (onLoadStart?.(event), onLoad?.(event), onLoadEnd?.(event)),
    style: [{ flex: 1, width: '100%', height: '100%', borderWidth: 0 }, style],
  });
});
export default WebView;
