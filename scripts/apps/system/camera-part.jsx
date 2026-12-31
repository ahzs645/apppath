// Expo's CameraView: the camera as a part of an app's screen.
import * as React from 'react';
import { StyleSheet, View } from 'react-native-web';
import { noop, pictures, system, toBase64 } from './expo.js';

/** Expo's modules with the camera that draws. `files` is the app's file store. */
export function withCamera(modules, files) {
  const { keep, exifOf } = pictures(files);
  const CameraView = React.forwardRef(function CameraView(
    {
      facing = 'back',
      zoom = 0,
      mirror,
      style,
      onCameraReady,
      onMountError,
      children,
      active = true,
      ...props
    },
    ref,
  ) {
    const video = React.useRef(null);
    const events = React.useRef({});
    events.current = { onCameraReady, onMountError };
    const front = facing === 'front';
    React.useEffect(() => {
      if (!active) return;
      let gone, stream;
      navigator.mediaDevices.getUserMedia({ video: { facingMode: front ? 'user' : 'environment' } }).then(
        async (next) => {
          stream = next;
          if (gone) return stream.getTracks().forEach((track) => track.stop());
          video.current.srcObject = stream;
          await video.current.play().catch(noop);
          events.current.onCameraReady?.();
        },
        (error) => gone || events.current.onMountError?.({ nativeEvent: { message: error.message } }),
      );
      return () => {
        gone = true;
        stream?.getTracks().forEach((track) => track.stop());
      };
    }, [front, active]);
    React.useImperativeHandle(ref, () => ({
      async takePictureAsync({ quality = 1, base64, exif } = {}) {
        const { grab, toBlob, permissions, placeForPhoto } = system() ?? {};
        if (!permissions?.allowed('camera')) throw Error('The camera is not allowed');
        if (!video.current?.videoWidth) throw Error('The camera is not ready');
        const canvas = grab(video.current, { mirror: front && mirror });
        const { width, height } = canvas;
        const { uri, bytes } = await keep(await toBlob(canvas, quality));
        return {
          uri,
          width,
          height,
          format: 'jpg',
          ...(base64 && { base64: toBase64(bytes) }),
          ...(exif && { exif: exifOf({ taken: Date.now(), place: placeForPhoto(), width, height }) }),
        };
      },
      pausePreview: async () => video.current?.pause(),
      resumePreview: async () => video.current?.play(),
      getAvailablePictureSizesAsync: async () => ['960x1280'],
    }));
    return (
      <View {...props} style={[{ overflow: 'hidden', backgroundColor: '#000' }, style]}>
        <video
          ref={video}
          muted
          playsInline
          aria-label="What the camera sees"
          style={{
            ...StyleSheet.absoluteFillObject,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            transform: `scale(${1 + zoom * 7}) scaleX(${front ? -1 : 1})`,
          }}
        />
        {children}
      </View>
    );
  });
  return { ...modules, 'expo-camera': { ...modules['expo-camera'], CameraView } };
}
