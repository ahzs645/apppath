import React, { useEffect, useRef, useState } from 'react';
import {
  addPhoto,
  chooseFiles,
  listPhotos,
  photoURL,
  removePhoto,
  watchPhotos,
} from '../../system/photos.js';
import { profiles, sampleDrag } from '../../controls/motion.js';
import { presentAlert } from '../../controls/alert.js';
import { easingOf, stillness } from '../../system/sheet.js';
import { Page, Stack } from '../kit.jsx';
import { Symbol } from '../icons.jsx';
import { device } from '../link.js';

export function usePhotos() {
  const [photos, set] = useState([]);
  useEffect(() => {
    let gone;
    const read = () => listPhotos().then((next) => gone || set(next));
    read();
    const stop = watchPhotos(read);
    return () => {
      gone = true;
      stop();
    };
  }, []);
  return photos;
}
const when = (time) =>
  new Date(time).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
const Picture = ({ photo, playing }) =>
  photo.kind === 'video' ? (
    <video src={photoURL(photo)} controls={playing} playsInline aria-label={photo.name} />
  ) : (
    <img src={photoURL(photo)} alt={photo.name} draggable={false} loading="lazy" />
  );

function Viewer({ photos, at, go }) {
  const strip = useRef(null);
  const drag = useRef(null);
  const photo = photos[at];
  function down(event) {
    if (!event.isPrimary || event.target.closest('video')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      lastY: -event.clientX,
      lastTime: event.timeStamp,
      velocity: 0,
    };
  }
  function move(event) {
    if (event.pointerId !== drag.current?.id) return;
    sampleDrag(drag.current, -event.clientX, event.timeStamp);
    const by = event.clientX - drag.current.x;
    const edge = (by > 0 && at === 0) || (by < 0 && at === photos.length - 1);
    strip.current.style.translate = `${edge ? by / 3 : by}px 0`;
  }
  function up(event) {
    if (event.pointerId !== drag.current?.id) return;
    const by = event.clientX - drag.current.x;
    const { velocity } = drag.current;
    drag.current = null;
    const width = strip.current.clientWidth;
    const next = at + (by < -width / 2 || velocity < -0.4 ? 1 : by > width / 2 || velocity > 0.4 ? -1 : 0);
    const to = Math.max(0, Math.min(photos.length - 1, next));
    const from = by + (to - at) * width;
    strip.current.style.translate = '';
    if (!stillness())
      strip.current.animate([{ translate: from + 'px 0' }, { translate: '0 0' }], {
        duration: profiles.push.duration,
        easing: easingOf(profiles.push),
      });
    if (to !== at) go(photos[to].id);
  }
  const share = () =>
    device().system.share({
      title: photo.name,
      files: [new File([photo.blob], photo.name, { type: photo.blob.type })],
    });
  const remove = () =>
    presentAlert('Delete this photo?', 'It is removed from this phone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          go((photos[at + 1] || photos[at - 1])?.id);
          removePhoto(photo.id);
        },
      },
    ]);
  return (
    <Page
      title={when(photo.taken)}
      className="ph-viewer"
      foot={
        <footer className="ph-foot">
          <button
            type="button"
            className="ph-round"
            data-ios-material="regular"
            aria-label="Share"
            onClick={share}
          >
            <Symbol name="share" />
          </button>
          <small>{photo.sample ? 'A sample' : photo.name}</small>
          {photo.sample ? (
            <span />
          ) : (
            <button
              type="button"
              className="ph-round"
              data-ios-material="regular"
              aria-label="Delete"
              onClick={remove}
            >
              <Symbol name="delete" />
            </button>
          )}
        </footer>
      }
    >
      <div
        ref={strip}
        className="ph-strip"
        tabIndex={0}
        role="group"
        aria-label={`Photo ${at + 1} of ${photos.length}. Use the arrow keys for the others`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={({ key }) => {
          const next = photos[at + ({ ArrowRight: 1, ArrowLeft: -1 }[key] || 0)];
          if (next) go(next.id);
        }}
      >
        {[-1, 0, 1].map((by) => (
          <div key={photos[at + by]?.id || by} aria-hidden={!!by} style={{ left: by * 100 + '%' }}>
            {photos[at + by] && <Picture photo={photos[at + by]} playing={!by} />}
          </div>
        ))}
      </div>
    </Page>
  );
}

export function Photos({ asked }) {
  const photos = usePhotos();
  const [shown, show] = useState(null);
  const at = photos.findIndex(({ id }) => id === shown);
  useEffect(() => {
    if (asked?.newest) listPhotos().then(([newest]) => show(newest?.id));
    else if (asked?.photo) show(asked.photo);
  }, [asked]);
  const add = async () => {
    for (const file of await chooseFiles({ accept: 'image/*,video/*' }))
      await addPhoto(file, {
        name: file.name,
        kind: file.type.startsWith('video/') ? 'video' : 'image',
      }).catch(() => presentAlert('This file could not be added', file.name));
  };
  return (
    <Stack
      pages={at < 0 ? [] : ['photo']}
      back={() => show(null)}
      render={(page) =>
        page ? (
          <Viewer photos={photos} at={at} go={show} />
        ) : (
          <Page
            title="Photos"
            large
            className="ph-library"
            end={
              <button
                type="button"
                className="ph-round"
                data-ios-material="regular"
                aria-label="Add photos from this computer"
                onClick={add}
              >
                <Symbol name="add" />
              </button>
            }
          >
            <div className="ap-photo-grid">
              {photos.map((photo) => (
                <button
                  type="button"
                  key={photo.id}
                  aria-label={`${photo.name}, ${when(photo.taken)}`}
                  onClick={() => show(photo.id)}
                >
                  <Picture photo={photo} />
                </button>
              ))}
            </div>
            <p className="ph-note">
              {photos.length} {photos.length === 1 ? 'item' : 'items'}. What you add stays in this browser.
            </p>
          </Page>
        )
      }
    />
  );
}
