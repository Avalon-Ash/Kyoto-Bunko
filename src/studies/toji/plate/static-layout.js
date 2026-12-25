// Where the still picture of a plate lies on a canvas (see static-plate.js). Pure maths, kept apart so it can be tested without Vite.
import {BASE_HALF, viewBox} from '../view.js';

/** The camera-plane box every picture covers: centred on the origin, REF_W x REF_H units (the home view at zoom 1 on a canvas of the same aspect). */
export const REF_W = BASE_HALF.w * 2, REF_H = BASE_HALF.h * 2;

/** The camera-plane box the picture of the shadow covers (one a light, for every ward): wider, so the shadow has died away before its edge. */
export const SHADOW_REF = Object.freeze({w: 1500, h: 1100});

/** The stage's shapes the room's pictures are made for, width over height: from a tall phone to an ultrawide screen. Past them the picture's edge shows. */
export const ROOM_ASPECT = Object.freeze({min: .45, max: 2.54});
/**
 * The camera-plane boxes the pictures of the room cover (scripts/bake-room.py traces them; docs/adr/0053), centred on the home view (view.js
 * HOME_RISE above the camera's target): `wide` holds the home view of every stage at least as wide as it is high, `tall` of the rest.
 * texel: the picture's pixels a unit.
 */
export const ROOM_REF = Object.freeze({
  wide: Object.freeze({w: 2 * BASE_HALF.h * ROOM_ASPECT.max, h: 2 * BASE_HALF.w, texel: 1.25}),
  tall: Object.freeze({w: 2 * BASE_HALF.w, h: 2 * BASE_HALF.w / ROOM_ASPECT.min, texel: 1}),
});

/**
 * The CSS that lays a picture over an element showing the camera-plane box (zoom, cx, cy) at the given size, in px:
 * the size the picture is drawn at and the offset of its top-left corner from the element's. `ref`: the camera-plane box the picture covers.
 */
export function pictureLayout(width, height, zoom = 1, cx = 0, cy = 0, ref = {w: REF_W, h: REF_H}) {
  const v = viewBox(width / height, zoom, cx, cy), w = v.halfW * 2, h = v.halfH * 2;
  return {width: width * ref.w / w, height: height * ref.h / h, left: width * (-ref.w / 2 - v.left) / w, top: height * (v.top - ref.h / 2) / h};
}
