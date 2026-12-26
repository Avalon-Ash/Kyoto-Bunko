"""Zone-by-zone luminance comparison across Before / Checkpoint (3dd4b78) / Fix / Path Trace,
plus per-light night decomposition, baked-occlusion audit, and 4-column board (tools/box-trace/out/board.png).
Run:
    python tools/box-trace/compare.py
"""
import json, sys
from pathlib import Path

sys.dont_write_bytecode = True
import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = HERE / 'out'
LIVE = HERE / 'live'
SHOTS = ROOT / 'shots-parts'
RELIEFS = ROOT / 'src/studies/toji/plate/reliefs'
LUMA = np.array([0.2126, 0.7152, 0.0722], np.float64)


def unsrgb(x):
    x = np.clip(np.asarray(x, np.float64), 0.0, 1.0)
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)


def inv_neutral_luma(rgb_srgb):
    """Invert three r186 NeutralToneMapping + sRGB to approximate scene-referred linear luminance."""
    y = unsrgb(rgb_srgb)
    start, d, desat = 0.76, 0.24, 0.15
    peak = y.max(axis=-1, keepdims=True)
    clamped_peak = np.minimum(peak, 0.999)
    p = np.where(peak > start, start - d + (d * d) / np.maximum(1.0 - clamped_peak, 1e-4), peak)
    g = np.where(peak > start, 1.0 - 1.0 / (desat * np.maximum(p - peak, 0.0) + 1.0), 0.0)
    c_comp = np.where(peak > start, (y - peak * g) / np.maximum(1.0 - g, 1e-4), y)
    c_shifted = np.where(peak > start, c_comp * (p / np.maximum(peak, 1e-6)), y)
    c_shifted = np.maximum(c_shifted, 0.0)
    m = c_shifted.min(axis=-1, keepdims=True)
    offset = np.where(m < 0.04, np.sqrt(np.maximum(m, 0.0) / 6.25) - m, 0.04)
    c = np.maximum(c_shifted + offset, 0.0)
    return c @ LUMA


def load_img(path, size=None):
    im = Image.open(path).convert('RGB')
    if size is not None and im.size != size:
        im = im.resize(size, Image.LANCZOS)
    return np.asarray(im, np.float64) / 255.0


def kinkaku_atlas_channels(at_xz):
    """Sample kita.avif plane 1 (gold, silver, dark=lacquer) and kita-light.avif (thrown, open) at Kinkakuji world xz."""
    # From src/studies/toji/plate/kita.js & reliefs/kita.js:
    # anchor=(-85, -19), h=158, aspect=1.1103 -> w=175.4274, foot=0.4976
    # left = -85 - 0.4976 * 175.4274 = -172.2927, top = -19 - 158 = -177.0
    # tile = [0.00391, 0.00294, 0.2998, 0.20346] (u, v, du, dv in full 3-plane atlas where plane 0 is v in [0, 1/3])
    left, top, w, h = -85.0 - 0.4976 * (158.0 * 1.1103), -177.0, 158.0 * 1.1103, 158.0
    tu, tv, tdu, tdv = 0.00391, 0.00294, 0.2998, 0.20346
    lx = (at_xz[..., 0] - left) / w
    lz = (at_xz[..., 1] - top) / h
    in_rect = (lx >= 0.0) & (lx <= 1.0) & (lz >= 0.0) & (lz <= 1.0)

    atlas = np.asarray(Image.open(RELIEFS / 'kita.avif').convert('RGB'), np.float64) / 255.0
    ah_full, aw_full = atlas.shape[:2]
    ah3 = ah_full // 3
    light = np.asarray(Image.open(RELIEFS / 'kita-light.avif').convert('RGB'), np.float64) / 255.0
    lh, lw = light.shape[:2]
    aw2, ah2 = aw_full // 2, ah_full // 6

    u = tu + np.clip(lx, 0, 0.9999) * tdu
    v0 = tv + np.clip(lz, 0, 0.9999) * tdv  # in [0, 1/3]
    ix = np.clip((u * aw_full).astype(int), 0, aw_full - 1)
    iy0 = np.clip((v0 * ah_full).astype(int), 0, ah3 - 1)
    p0 = atlas[iy0, ix]            # normals + line
    p1 = atlas[iy0 + ah3, ix]      # gold, silver, dark (MAT.lacquer)
    p2 = atlas[iy0 + 2 * ah3, ix]  # height, red (MAT.lamp), snow

    # kita-light.avif: half-size plane 0 (thrown) at [0:ah2, 0:aw2], plane 1 (sky open) at [ah2:2*ah2, 0:aw2]
    lix = np.clip((u * aw2).astype(int), 0, aw2 - 1)
    liy = np.clip((v0 * 3.0 * ah2).astype(int), 0, ah2 - 1)
    thrown = (light[liy, lix] ** 2) * 1.5
    open_sky = (light[liy + ah2, lix, 0] ** 2)
    return in_rect, lx, lz, p0, p1, p2, thrown, open_sky


def build_masks(seen_path, target_size):
    """Build 6 semantic masks from trace.py's primary-ray geometry + kita.avif material channels."""
    d = np.load(seen_path)
    mat_id = d['mat_id']
    at = d['at']
    normal = d['normal']
    labels = list(d['labels'])
    H0, W0 = mat_id.shape
    W, H = target_size
    if (W0, H0) != (W, H):
        yi = np.clip((np.arange(H) * H0 / H).astype(int), 0, H0 - 1)
        xi = np.clip((np.arange(W) * W0 / W).astype(int), 0, W0 - 1)
        mat_id = mat_id[yi][:, xi]
        at = at[yi][:, xi]
        normal = normal[yi][:, xi]

    id_of = {name: i for i, name in enumerate(labels)}
    x, z = at[..., 0], at[..., 1]
    in_k, lx, lz, p0, p1, p2, thrown, open_sky = kinkaku_atlas_channels(at)
    is_piece = (mat_id >= 2)
    is_lid = (mat_id == id_of['lid'])

    # Exact material classes on Kinkakuji matching three-renderer.js kyotoReliefCover():
    # p1.r = gold (roofPowder), p1.g = silver (hyomonSilver), p1.b = dark (MAT.lacquer), p2.g = red (MAT.lamp)
    k_gold = in_k & is_piece & (p1[..., 0] > 0.5) & (p1[..., 0] >= p1[..., 1]) & (p1[..., 0] >= p1[..., 2]) & (p2[..., 1] < 0.5)
    k_silver = in_k & is_piece & (p1[..., 1] > 0.5) & (p1[..., 1] > p1[..., 0]) & (p1[..., 1] >= p1[..., 2])
    k_lacquer = in_k & is_piece & (p1[..., 2] > 0.5) & (p1[..., 2] > p1[..., 0]) & (p1[..., 2] > p1[..., 1])

    # Three roofs vs three front walls & railings on Kinkakuji (verified visually via out/masks.png):
    # 3F roof: lz in [0.06, 0.22]; 3F front wall/railing: [0.23, 0.36]
    # 2F roof: lz in [0.37, 0.49]; 2F front wall/railing: [0.51, 0.62]
    # 1F roof: lz in [0.63, 0.72]; 1F front wall/railing: [0.73, 0.87]
    roof_band = ((lz >= 0.06) & (lz < 0.22)) | ((lz >= 0.37) & (lz < 0.49)) | ((lz >= 0.63) & (lz < 0.72))
    wall_band = ((lz >= 0.23) & (lz < 0.36)) | ((lz >= 0.51) & (lz < 0.62)) | ((lz >= 0.73) & (lz < 0.87))

    roof = k_gold & roof_band
    front = k_gold & wall_band
    # Black lacquer doorway & windows on 1F & 2F (exclude outer eave shadows by staying in lz in [0.50, 0.88])
    window = k_lacquer & (lz >= 0.50) & (lz <= 0.88)
    plinth = k_silver & (lz >= 0.80)

    # West pine: anchor=(-304, -28), h=108
    pine = is_piece & (x >= -360) & (x <= -230) & (z >= -145) & (z <= -22)

    # Kinugasa hill: golden powder ridge to the right of Kinkakuji (anchor=(0, -78), h=124 -> z in [-202, -78])
    hill = is_lid & (x >= 35) & (x <= 185) & (z >= -170) & (z <= -115)

    return {
        '屋面': roof,
        '正面': front,
        '窗口': window,
        '基壇': plinth,
        '松': pine,
        '丘陵': hill,
    }, normal, thrown, open_sky, (in_k, lx, lz, p0, p1, p2)


def save_mask_overlay(base_img, masks, out_path):
    vis = (base_img * 255).astype(np.float64)
    colors = {
        '屋面': np.array([255, 60, 60]),     # red
        '正面': np.array([60, 220, 255]),    # cyan
        '窗口': np.array([255, 40, 255]),    # magenta
        '基壇': np.array([80, 255, 80]),     # green
        '松': np.array([255, 220, 40]),      # yellow
        '丘陵': np.array([120, 120, 255]),   # blue
    }
    for name, m in masks.items():
        vis[m] = vis[m] * 0.45 + colors[name] * 0.55
    Image.fromarray(np.clip(vis, 0, 255).astype(np.uint8)).save(out_path)


def save_board(day_imgs, night_imgs, out_path):
    """4-column x 2-row comparison board (Before | Checkpoint | Fix | Path Trace)."""
    cols = [('before', 'Before (legacy)'), ('after', 'Checkpoint (3dd4b78)'), ('fix', 'Fix (current)'), ('trace', 'Path Trace')]
    H, W = next(iter(day_imgs.values())).shape[:2]
    x0, y0, x1, y1 = 0, int(H * 0.16), int(W * 0.78), int(H * 0.94)
    cw, ch = 460, round(460 * (y1 - y0) / (x1 - x0))
    lbl, gap = 26, 8
    board_w = len(cols) * cw + (len(cols) + 1) * gap
    board_h = 2 * (ch + lbl + gap) + gap
    board = Image.new('RGB', (board_w, board_h), (22, 22, 26))
    draw = ImageDraw.Draw(board)
    for r_idx, (row_title, imgs) in enumerate([('DAY', day_imgs), ('NIGHT', night_imgs)]):
        yt = gap + r_idx * (ch + lbl + gap)
        for c_idx, (key, title) in enumerate(cols):
            xt = gap + c_idx * (cw + gap)
            if key in imgs:
                crop = imgs[key][y0:y1, x0:x1]
                im = Image.fromarray(np.clip(crop * 255 + 0.5, 0, 255).astype(np.uint8)).resize((cw, ch), Image.LANCZOS)
                board.paste(im, (xt, yt + lbl))
            draw.text((xt + 4, yt + 6), f'{row_title} | {title}', fill=(240, 235, 220))
    board.save(out_path)


def main():
    seen_path = OUT / 'kita-day-near.seen.npz'
    if not seen_path.exists():
        sys.exit(f'Missing {seen_path}; run trace.py first')

    ref_img = Image.open(SHOTS / 'after/kita-day-near.png')
    size = ref_img.size  # (1182, 570)
    masks, normal, thrown, open_sky, kinfo = build_masks(seen_path, size)
    save_mask_overlay(load_img(SHOTS / 'after/kita-day-near.png', size), masks, OUT / 'masks.png')

    # Diagnostic: inspect central 1F black lacquer doorway specifically (lz in [0.74, 0.86], lx in [0.40, 0.52])
    in_k, lx, lz, p0, p1, p2 = kinfo
    door = masks['窗口'] & (lz >= 0.74) & (lz <= 0.86) & (lx >= 0.40) & (lx <= 0.52)
    left_win = masks['窗口'] & (lz >= 0.74) & (lz <= 0.86) & (lx >= 0.22) & (lx <= 0.39)
    print(f'Sub-masks: door={int(door.sum())}px open={np.median(open_sky[door]):.3f}, left_win={int(left_win.sum())}px open={np.median(open_sky[left_win]):.3f}')
    # Test physical heightfield self-shadowing on kita.avif Plane 2 .r (low) along day & night key light directions
    atlas_raw = np.asarray(Image.open(RELIEFS / 'kita.avif').convert('RGB'), np.float64) / 255.0
    ah3 = atlas_raw.shape[0] // 3
    H_map = atlas_raw[2 * ah3:3 * ah3, :, 0]
    ah_full, aw_full = atlas_raw.shape[:2]
    left_k, top_k, w_k, h_k = -85.0 - 0.4976 * (158.0 * 1.1103), -177.0, 158.0 * 1.1103, 158.0
    tu, tv, tdu, tdv = 0.00391, 0.00294, 0.2998, 0.20346
    to_uv = np.array([tdu / w_k, (tdv * 3.0) / h_k])  # in single-plane [0..1] coords
    def eval_hf_shadow(L_dir, penumbra):
        L = np.array(L_dir, np.float64); L /= np.linalg.norm(L)
        step_xz = np.array([L[0], L[2]]) / max(L[1], 0.12) * 10.0  # rise = 10
        step_uv = step_xz * to_uv
        u0 = tu + np.clip(lx, 0, 0.9999) * tdu
        v0 = (tv + np.clip(lz, 0, 0.9999) * tdv) * 3.0
        h0 = p2[..., 0]
        vis = np.ones_like(h0)
        alive = in_k & (h0 > 0.01)
        for i in range(1, 13):
            t = (i / 12.0) * 0.85
            su = np.clip(((u0 + step_uv[0] * t) * aw_full).astype(int), 0, aw_full - 1)
            sv = np.clip(((v0 + step_uv[1] * t) * ah3).astype(int), 0, ah3 - 1)
            sh = H_map[sv, su]
            alive &= (sh > 0.01)
            # Soft horizon shadow: excess height over ray, scaled by penumbra cone width
            occ = np.where(alive, (sh - (h0 + t)) / (t * penumbra + 0.015), 0.0)
            vis = np.minimum(vis, np.clip(1.0 - occ, 0.0, 1.0))
        return vis
    for lbl, L_dir, pen in [('DAY key', (-0.5, 0.78, 0.22), 0.20), ('NIGHT candle', (-373.0, 209.0, -156.0), 0.06)]:
        vis = eval_hf_shadow(L_dir, pen)
        L_u = np.array(L_dir, np.float64); L_u /= np.linalg.norm(L_u)
        # Also print median height h0, dot(atlas_N, L), and dot(mesh_N, L)
        sl = p0[..., :2] * 2.0 - 1.0
        N_at = np.stack([sl[..., 0], np.sqrt(np.maximum(0.0, 1.0 - (sl ** 2).sum(-1))), sl[..., 1]], -1)
        N_at /= np.maximum(np.linalg.norm(N_at, axis=-1, keepdims=True), 1e-9)
        dn_a_r = float(np.median(np.clip(N_at[masks['屋面']] @ L_u, 0, 1)))
        dn_a_f = float(np.median(np.clip(N_at[masks['正面']] @ L_u, 0, 1)))
        dn_m_r = float(np.median(np.clip(normal[masks['屋面']] @ L_u, 0, 1)))
        dn_m_f = float(np.median(np.clip(normal[masks['正面']] @ L_u, 0, 1)))
        print(f'  {lbl:12s}: dot(atlasN,L) roof={dn_a_r:.3f} front={dn_a_f:.3f} (f/r={dn_a_f/max(dn_a_r,1e-6):.3f}) | dot(meshN,L) roof={dn_m_r:.3f} front={dn_m_f:.3f} (f/r={dn_m_f/max(dn_m_r,1e-6):.3f}) | h0 roof={np.median(p2[masks["屋面"],0]):.3f} front={np.median(p2[masks["正面"],0]):.3f}')
    for label, path in [
        ('before', SHOTS / 'before/kita-night-near.png'),
        ('after', SHOTS / 'after/kita-night-near.png'),
        ('fix', SHOTS / 'fix/kita-night-near.png'),
        ('direct', LIVE / 'lights/night-direct.png'),
        ('sh', LIVE / 'lights/night-sh.png'),
        ('refl', LIVE / 'lights/night-refl.png'),
        ('baked', LIVE / 'lights/night-baked.png'),
        ('lamp', LIVE / 'lights/night-lamp.png'),
        ('nolamp', LIVE / 'lights/night-nolamp.png'),
        ('trace', OUT / 'kita-night-near.png'),
    ]:
        if path.exists():
            im = load_img(path, size)
            dy = float(np.median(unsrgb(im[door]) @ LUMA))
            ly = float(np.median(unsrgb(im[left_win]) @ LUMA))
            drgb = np.median(unsrgb(im[door]), axis=0)
            lrgb = np.median(unsrgb(im[left_win]), axis=0)
            print(f'  {label:8s} door_Y={dy:.4f} rgb=({drgb[0]:.3f},{drgb[1]:.3f},{drgb[2]:.3f}) | left_win_Y={ly:.4f} rgb=({lrgb[0]:.3f},{lrgb[1]:.3f},{lrgb[2]:.3f})')

    # Audit: decode box.json candle.avif & autumn.moon.avif & check probe radiance at door/left_win/roof/front!
    box_dir = ROOT / 'src/studies/toji/plate/room/box'
    box_meta = json.loads((box_dir / 'box.json').read_text('utf8'))
    def decode_pano(name):
        entry = box_meta['maps'][name]
        u8 = np.asarray(Image.open(box_dir / entry['file']).convert('RGB'), np.float64) / 255.0
        out = np.zeros_like(u8)
        for ch in range(3):
            t = u8[..., ch]
            sc, kn, vm, sp = entry['scale'][ch], entry['knee'][ch], entry['max'][ch], entry['split'][ch]
            if sp >= 1.0 or kn >= vm:
                out[..., ch] = sc * np.expm1(t * np.log1p(vm / sc))
            else:
                lo = sc * np.expm1(np.minimum(t, sp) / sp * np.log1p(kn / sc))
                hi = kn * np.exp((np.maximum(t, sp) - sp) / (1.0 - sp) * np.log(vm / kn))
                out[..., ch] = np.where(t <= sp, lo, hi)
        return out
    def sample_pano(img, dirs):
        h, w = img.shape[:2]
        d = dirs / np.maximum(np.linalg.norm(dirs, axis=-1, keepdims=True), 1e-12)
        u = np.arctan2(d[..., 2], d[..., 0]) / (2.0 * np.pi) + 0.5
        v = np.arcsin(np.clip(d[..., 1], -1.0, 1.0)) / np.pi + 0.5
        ix = np.clip(np.round(u * w - 0.5).astype(int) % w, 0, w - 1)
        iy = np.clip(np.round((1.0 - v) * h - 0.5).astype(int), 0, h - 1)
        return img[iy, ix]
    bmin = np.array(box_meta['box']['min'], np.float64)
    bmax = np.array(box_meta['box']['max'], np.float64)
    orig = np.array(box_meta['origin'], np.float64)
    def box_proj(p, r):
        r = r / np.maximum(np.linalg.norm(r, axis=-1, keepdims=True), 1e-12)
        inv = np.where(np.abs(r) > 1e-6, 1.0 / np.where(np.abs(r) > 1e-6, r, 1.0), 1e20)
        t = np.min(np.maximum((bmax - p) * inv, (bmin - p) * inv), axis=-1, keepdims=True)
        return p + r * t - orig
    pano_candle = decode_pano('candle')
    pano_moon = decode_pano('autumn.moon')
    pano_night = (pano_moon + pano_candle) * 5.5704
    V = np.array([430.0, 680.0, 920.0]); V /= np.linalg.norm(V)
    d_seen = np.load(seen_path)
    H0, W0 = d_seen['mat_id'].shape
    yi = np.clip((np.arange(size[1]) * H0 / size[1]).astype(int), 0, H0 - 1)
    xi = np.clip((np.arange(size[0]) * W0 / size[0]).astype(int), 0, W0 - 1)
    P3 = np.stack([d_seen['at'][yi][:, xi, 0], d_seen['high'][yi][:, xi], d_seen['at'][yi][:, xi, 1]], axis=-1)
    # Also compute atlas normal from p0.xy (as three-renderer.js does!)
    sl = p0[..., :2] * 2.0 - 1.0
    nz = np.sqrt(np.maximum(0.0, 1.0 - (sl ** 2).sum(-1)))
    N_atlas = np.stack([sl[..., 0], nz, sl[..., 1]], axis=-1)
    N_atlas /= np.maximum(np.linalg.norm(N_atlas, axis=-1, keepdims=True), 1e-9)
    print('\nProbe radiance audit (night, exposed * 5.5704) comparing flat N=(0,1,0) vs atlas N vs mesh N:')
    for zname, zm in [('door', door), ('left_win', left_win), ('屋面', masks['屋面']), ('正面', masks['正面'])]:
        pts = P3[zm]
        for nlabel, nn in [('flat(0,1,0)', np.broadcast_to([0., 1., 0.], pts.shape)), ('atlas_N', N_atlas[zm]), ('mesh_N', normal[zm])]:
            dotVN = np.sum(V * nn, axis=-1, keepdims=True)
            R = 2.0 * dotVN * nn - V
            D = box_proj(pts, R)
            L = sample_pano(pano_night, D)
            # Fresnel Schlick F0=0.04
            F = 0.04 + 0.96 * np.maximum(1.0 - np.clip(dotVN[..., 0], 0, 1), 0) ** 5
            Ly = L @ LUMA
            print(f'  {zname:8s} {nlabel:11s}: meanN=({nn[:,0].mean():+.2f},{nn[:,1].mean():+.2f},{nn[:,2].mean():+.2f}) R_med=({np.median(R[:,0]):+.2f},{np.median(R[:,1]):+.2f},{np.median(R[:,2]):+.2f}) L_in_p50={np.median(Ly):.3f} F_p50={np.median(F):.3f} F*L_p50={np.median(F*Ly):.4f}')

    print('Mask pixel counts, mean world normals, and baked kita-light.avif (open_sky, thrown_Y):')
    for k, m in masks.items():
        n = normal[m].mean(0) if m.any() else np.zeros(3)
        o50 = float(np.median(open_sky[m])) if m.any() else 0.0
        o25 = float(np.percentile(open_sky[m], 25)) if m.any() else 0.0
        t50 = float(np.median((thrown[m] @ LUMA))) if m.any() else 0.0
        print(f'  {k:4s}: {int(m.sum()):6d} px  mean_N=({n[0]:+.2f},{n[1]:+.2f},{n[2]:+.2f})  open_p25/p50={o25:.3f}/{o50:.3f}  thrown_p50={t50:.4f}')

    col_sources = {
        'day': {
            'before': SHOTS / 'before/kita-day-near.png',
            'after': SHOTS / 'after/kita-day-near.png',
            'fix': SHOTS / 'fix/kita-day-near.png',
            'trace': OUT / 'kita-day-near.png',
        },
        'night': {
            'before': SHOTS / 'before/kita-night-near.png',
            'after': SHOTS / 'after/kita-night-near.png',
            'fix': SHOTS / 'fix/kita-night-near.png',
            'trace': OUT / 'kita-night-near.png',
        },
    }

    loaded = {'day': {}, 'night': {}}
    for tod in ('day', 'night'):
        for key, path in col_sources[tod].items():
            if path.exists():
                loaded[tod][key] = load_img(path, size)

    def print_table(tod):
        imgs = loaded[tod]
        cols = ['before', 'after', 'fix', 'trace']
        headers = {'before': '改映前', 'after': '檢查點', 'fix': '這次', 'trace': '光追'}
        print(f'\n=== {tod.upper()} (線性顯示亮度中位數 unsrgb@LUMA) ===')
        print(f'{"分區":6s}' + ''.join(f'{headers[c]:>12s}' for c in cols))
        stats = {c: {} for c in cols}
        for zone, m in masks.items():
            row = f'{zone:6s}'
            for c in cols:
                if c in imgs:
                    y = float(np.median(unsrgb(imgs[c][m]) @ LUMA))
                    stats[c][zone] = y
                    row += f'{y:12.4f}'
                else:
                    row += f'{"-":>12s}'
            print(row)
        row = f'{"正面/屋面":6s}'
        for c in cols:
            if c in imgs and stats[c].get('屋面', 0) > 1e-6:
                r = stats[c]['正面'] / stats[c]['屋面']
                row += f'{r:12.3f}'
            else:
                row += f'{"-":>12s}'
        print(row)
        if 'trace' in imgs:
            tr_r = stats['trace']['正面'] / max(stats['trace']['屋面'], 1e-6)
            for c in ('before', 'after', 'fix'):
                if c in imgs:
                    r = stats[c]['正面'] / max(stats[c]['屋面'], 1e-6)
                    diff = (r - tr_r) / tr_r * 100.0
                    print(f'  {headers[c]} 正面/屋面 vs 光追: {r:.3f} vs {tr_r:.3f} ({diff:+.1f}%)')
            if tod == 'day' and 'after' in imgs and 'fix' in imgs:
                print('  白天各區距光追誤差 (|這次-光追| vs |檢查點-光追|):')
                for zone in masks:
                    da = abs(stats['after'][zone] - stats['trace'][zone])
                    df = abs(stats['fix'][zone] - stats['trace'][zone])
                    ok = 'OK' if df <= da + 1e-4 else 'WORSE'
                    print(f'    {zone:4s}: after={da:.4f} -> fix={df:.4f} ({df - da:+.4f}) [{ok}]')

    print_table('day')
    print_table('night')

    def print_lights(title, folder, all_path):
        light_files = [
            ('方向光 (direct)', folder / 'night-direct.png'),
            ('球諧漫射 (sh)', folder / 'night-sh.png'),
            ('房間反射 (refl)', folder / 'night-refl.png'),
            ('舊烘光 (baked)', folder / 'night-baked.png'),
            ('手上的燈 (lamp)', folder / 'night-lamp.png'),
            ('無手燈總和 (nolamp)', folder / 'night-nolamp.png'),
            ('即時全開 (all)', all_path),
            ('光追 (trace)', OUT / 'kita-night-near.png'),
        ]
        if not any(p.exists() for _, p in light_files[:5]):
            return
        print(f'\n=== {title} (顯示線性 / 場景線性中位數) ===')
        print(f'{"光源":20s}  {"正面(disp/scene)":>18s}  {"窗口(disp/scene)":>18s}  {"屋面(disp/scene)":>18s}  {"正面/屋面(d/s)":>14s}')
        for label, path in light_files:
            if not path.exists():
                continue
            im = load_img(path, size)
            vals = {}
            for z in ('正面', '窗口', '屋面'):
                m = masks[z]
                yd = float(np.median(unsrgb(im[m]) @ LUMA))
                ys = float(np.median(inv_neutral_luma(im[m])))
                vals[z] = (yd, ys)
            rd = vals['正面'][0] / max(vals['屋面'][0], 1e-6)
            rs = vals['正面'][1] / max(vals['屋面'][1], 1e-6)
            print(f'{label:20s}  {vals["正面"][0]:8.4f}/{vals["正面"][1]:8.4f}  {vals["窗口"][0]:8.4f}/{vals["窗口"][1]:8.4f}  {vals["屋面"][0]:8.4f}/{vals["屋面"][1]:8.4f}  {rd:6.3f}/{rs:6.3f}')

    print_lights('NIGHT PER-LIGHT CONTRIBUTION — CHECKPOINT (3dd4b78)', LIVE / 'lights', SHOTS / 'after/kita-night-near.png')
    print_lights('NIGHT PER-LIGHT CONTRIBUTION — FIX (current)', LIVE / 'lights-fix', SHOTS / 'fix/kita-night-near.png')

    save_board(loaded['day'], loaded['night'], OUT / 'board.png')
    print(f'\nSaved {OUT / "board.png"} and {OUT / "masks.png"}')


if __name__ == '__main__':
    main()
