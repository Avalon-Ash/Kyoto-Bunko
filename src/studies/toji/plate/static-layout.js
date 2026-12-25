// Where the still picture of a plate (static-plate.js) and those of the room (../backdrop.js) lie on a canvas. Pure maths, kept apart so it can be tested without Vite.
import {BASE_HALF, HOME_RISE, ROOM_ASPECT, viewBox} from '../view.js';

/** The camera-plane box every picture of a plate covers, a pixel a unit: centred on the camera's target, it holds the whole box. Of the pictures' own, whatever the home view shows. */
export const REF_W = 950, REF_H = 680;

/** The camera-plane box the picture of the shadow covers (one a light, for every ward): wider, so the shadow has died away before its edge, also the long one of a low candle (room.js ROOM.candle). */
export const SHADOW_REF = Object.freeze({w: 2000, h: 1200});

/**
 * The home's head lies on the top of the page and the room goes on behind it (bunko-ui.css .app-header, toji/bunko.css --over-head), so its pictures
 * reach further up than the stage. head: how high the head is, px, on the pages narrow or low enough to need the most (its two rows; the wide page's one row is
 * lower). narrow: the narrowest stage `tall` is for; low: the lowest `wide` is, a small phone on its side, px: where a pixel is most of the room.
 */
export const ROOM_HEAD = Object.freeze({head: 100, narrow: 320, low: 222});
/** That much in camera-plane units. `wide` has room to spare over a low stage already, being as high as a square one needs. */
const UP = {
  wide: ROOM_HEAD.head * 2 * BASE_HALF.h / ROOM_HEAD.low - (BASE_HALF.w - BASE_HALF.h),
  tall: ROOM_HEAD.head * 2 * BASE_HALF.w / ROOM_HEAD.narrow,
};

/**
 * The camera-plane boxes the pictures of the room cover (scripts/bake-room.py traces them; docs/adr/0053): `wide` holds the home view (view.js, centred HOME_RISE
 * above the camera's target) of every stage at least as wide as it is high, `tall` of the rest, and each what is behind the head over it.
 * y: how far the box's centre is above the target. texel: the picture's pixels a unit.
 */
export const ROOM_REF = Object.freeze({
  wide: Object.freeze({w: 2 * BASE_HALF.h * ROOM_ASPECT.max, h: 2 * BASE_HALF.w + UP.wide, y: HOME_RISE + UP.wide / 2, texel: 1.25}),
  tall: Object.freeze({w: 2 * BASE_HALF.w, h: 2 * BASE_HALF.w / ROOM_ASPECT.min + UP.tall, y: HOME_RISE + UP.tall / 2, texel: 1}),
});

/**
 * The CSS that lays a picture over an element showing the camera-plane box (zoom, cx, cy) at the given size, in px:
 * the size the picture is drawn at and the offset of its top-left corner from the element's. `ref`: the camera-plane box the picture covers, its centre `y` over the target.
 * @param {number} width @param {number} height @param {number} [zoom] @param {number} [cx] @param {number} [cy] @param {{w: number, h: number, y?: number}} [ref]
 */
export function pictureLayout(width, height, zoom = 1, cx = 0, cy = 0, ref = {w: REF_W, h: REF_H}) {
  const v = viewBox(width / height, zoom, cx, cy), w = v.halfW * 2, h = v.halfH * 2;
  return {width: width * ref.w / w, height: height * ref.h / h, left: width * (-ref.w / 2 - v.left) / w, top: height * (v.top - (ref.y ?? 0) - ref.h / 2) / h};
}
