import React, { useEffect, useRef } from 'react';
import { device, phone } from '../link.js';

// The same camera that an app gets when it asks for a photo.
export function Camera({ front }) {
  const box = useRef(null);
  const camera = useRef(null);
  useEffect(() => {
    const { system } = device();
    system.permissions.trust('camera');
    camera.current = system.cameraView(box.current, {
      openPhotos: () => phone.open('photos', { newest: true }),
    });
    const { photo, video, zoom } = camera.current;
    phone.camera = { photo, video, zoom };
    return () => {
      phone.camera = undefined;
      camera.current.close();
    };
  }, []);
  // A camera that nobody looks at is off.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) return void (first.current = false);
    if (front) camera.current.restart();
    else camera.current.pause();
  }, [front]);
  useEffect(() => {
    let source = device().settings.get().camera;
    return device().settings.subscribe(({ camera: next }) => {
      if (next === source) return;
      source = next;
      camera.current.restart();
    });
  }, []);
  return <div ref={box} className="ph-camera" />;
}
