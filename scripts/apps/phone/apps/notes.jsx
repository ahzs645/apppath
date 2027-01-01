import React, { useEffect, useRef, useState } from 'react';
import { Group, Page, Row, Stack } from '../kit.jsx';
import { Symbol } from '../icons.jsx';
import { set, useStore } from '../state.js';
import { device } from '../link.js';

const titleOf = ({ text }) => text.trim().split('\n')[0] || 'New Note';
const day = (time) =>
  new Date(time).toDateString() === new Date().toDateString()
    ? new Date(time).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    : new Date(time).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

function Note({ note, remove }) {
  const field = useRef(null);
  useEffect(() => {
    if (!note.text) field.current.focus();
  }, []);
  const write = ({ target }) =>
    set(({ notes }) => ({
      notes: notes.map((old) =>
        old.id === note.id ? { ...old, text: target.value, changed: Date.now() } : old,
      ),
    }));
  return (
    <Page
      title={titleOf(note)}
      className="ph-note-page"
      end={
        <>
          <button
            type="button"
            className="ph-round"
            data-ios-material="regular"
            aria-label="Share"
            onClick={() => device().system.share({ title: titleOf(note), text: note.text })}
          >
            <Symbol name="share" />
          </button>
          <button
            type="button"
            className="ph-round"
            data-ios-material="regular"
            aria-label="Delete"
            onClick={remove}
          >
            <Symbol name="delete" />
          </button>
        </>
      }
    >
      <textarea
        ref={field}
        aria-label="Note"
        autoCapitalize="sentences"
        placeholder="Write something"
        value={note.text}
        onChange={write}
      />
    </Page>
  );
}

export function Notes({ asked }) {
  const { notes } = useStore();
  const [shown, show] = useState(null);
  const note = notes.find(({ id }) => id === shown);
  const drop = (id) => set((state) => ({ notes: state.notes.filter((item) => item.id !== id) }));
  const back = () => {
    if (note && !note.text.trim()) drop(note.id);
    show(null);
  };
  const add = () => {
    const id = crypto.randomUUID();
    set((state) => ({ notes: [{ id, text: '', changed: Date.now() }, ...state.notes] }));
    show(id);
  };
  useEffect(() => {
    if (asked?.note) show(asked.note);
    else if (asked?.fresh) add();
  }, [asked]);
  return (
    <Stack
      pages={note ? [note.id] : []}
      back={back}
      render={(page) => {
        const open = page && notes.find(({ id }) => id === page);
        return open ? (
          <Note
            key={open.id}
            note={open}
            remove={() => {
              show(null);
              drop(open.id);
            }}
          />
        ) : (
          <Page
            title="Notes"
            large
            end={
              <button
                type="button"
                className="ph-round"
                data-ios-material="regular"
                aria-label="New note"
                onClick={add}
              >
                <Symbol name="write" />
              </button>
            }
          >
            {notes.length ? (
              <Group>
                {[...notes]
                  .sort((a, b) => b.changed - a.changed)
                  .map((item) => (
                    <Row
                      key={item.id}
                      title={titleOf(item)}
                      detail={
                        day(item.changed) +
                        '  ' +
                        (item.text.trim().split('\n').slice(1).find(Boolean) || 'No other text')
                      }
                      onPress={() => show(item.id)}
                    />
                  ))}
              </Group>
            ) : (
              <p className="ph-empty">No notes yet</p>
            )}
          </Page>
        );
      }}
    />
  );
}
