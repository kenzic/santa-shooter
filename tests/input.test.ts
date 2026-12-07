import { describe, expect, it } from 'vitest';
import { Input } from '../src/core/Input';

function setup() {
  const target = new EventTarget();
  const input = new Input(target as unknown as Window);
  const key = (type: 'keydown' | 'keyup', code: string) => {
    const e = new Event(type, { cancelable: true });
    Object.defineProperty(e, 'code', { value: code });
    target.dispatchEvent(e);
  };
  // one game frame: read the inputs, then clear the edges
  const frame = (fn: () => void) => {
    fn();
    input.poll();
    const s = { fire: input.fire, pressed: input.firePressed, released: input.fireReleased };
    input.endFrame();
    return s;
  };
  return { input, key, frame };
}

describe('fire edges', () => {
  it('treat both fire keys as one button', () => {
    const { key, frame } = setup();
    expect(frame(() => key('keydown', 'Space'))).toEqual({ fire: true, pressed: true, released: false });
    // adding the other key isn't a new press...
    expect(frame(() => key('keydown', 'KeyJ'))).toEqual({ fire: true, pressed: false, released: false });
    // ...and letting go of one while the other is held isn't a release
    expect(frame(() => key('keyup', 'Space'))).toEqual({ fire: true, pressed: false, released: false });
    expect(frame(() => key('keyup', 'KeyJ'))).toEqual({ fire: false, pressed: false, released: true });
  });

  it('treat keyboard and touch fire as one button', () => {
    const { input, key, frame } = setup();
    expect(frame(() => input.touchFireDown())).toEqual({ fire: true, pressed: true, released: false });
    expect(frame(() => key('keydown', 'Space'))).toEqual({ fire: true, pressed: false, released: false });
    expect(frame(() => input.touchFireUp())).toEqual({ fire: true, pressed: false, released: false });
    expect(frame(() => key('keyup', 'Space'))).toEqual({ fire: false, pressed: false, released: true });
  });

  it('still reports a quick tap inside one frame', () => {
    const { key, frame } = setup();
    expect(
      frame(() => {
        key('keydown', 'KeyJ');
        key('keyup', 'KeyJ');
      }),
    ).toEqual({ fire: false, pressed: true, released: true });
  });
});
