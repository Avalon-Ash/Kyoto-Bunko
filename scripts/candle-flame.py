#!/usr/bin/env python3
"""Physical semi-analytical laminar diffusion flame generator for candle flames.

Computes axisymmetric (r, z) temperature, soot volume fraction, volumetric RGB
emission (linear Rec.709, W / (m^3 * sr)), and absorption coefficients from
Roper (1977) flame height scaling, Planck radiation, Rayleigh + Hottel-Broughton
(1932) soot optics, CIE 1931 color matching (Wyman et al., 2013), and base
CH*/C2* chemiluminescence.

Dependencies: numpy, Pillow (no external data files).
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from dataclasses import asdict, dataclass
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

# ---------------------------------------------------------------------------
# Fundamental SI physical constants (BIPM 2019 exact definitions)
# ---------------------------------------------------------------------------
H_PLANCK = 6.62607015e-34      # J * s
C_LIGHT = 2.99792458e8         # m / s
K_BOLTZ = 1.380649e-23         # J / K
R_GAS = 8.314462618            # J / (mol * K)
SIGMA_SB = 5.670374419e-8      # W / (m^2 * K^4)
K_M = 683.0                    # lm / W at 540e12 Hz (photopic peak)

C1L = 2.0 * H_PLANCK * C_LIGHT**2       # W * m^2 / sr
C2 = H_PLANCK * C_LIGHT / K_BOLTZ       # m * K

T_AMBIENT = 298.15             # K
P_AMBIENT = 101325.0           # Pa

# ---------------------------------------------------------------------------
# Soot optical parameters (Rayleigh limit + Hottel & Broughton 1932)
# ---------------------------------------------------------------------------
E_M_SOOT = 0.26                # Soot absorption function E(m) near 550 nm
LAM0_M = 550.0e-9              # Reference wavelength [m]
LAM_BREAK_M = 800.0e-9         # Visible/IR dispersion break [m]
ALPHA_VIS = 1.39               # Hottel & Broughton (1932) visible exponent
ALPHA_IR = 0.95                # Hottel & Broughton (1932) IR exponent
KAPPA0_SOOT = 6.0 * math.pi * E_M_SOOT / LAM0_M  # m^-1 per unit f_v at 550 nm

# Effective Rec.709 primary wavelengths for channel absorption coefficients [m]
LAM_RGB_M = np.array([610.0e-9, 545.0e-9, 460.0e-9], dtype=np.float64)

# CIE XYZ -> Linear Rec.709 (D65) matrix (high-precision ITU-R BT.709 / sRGB)
XYZ_TO_REC709 = np.array(
    [
        [3.2404542, -1.5371385, -0.4985314],
        [-0.9692660, 1.8760108, 0.0415560],
        [0.0556434, -0.2040259, 1.0572252],
    ],
    dtype=np.float64,
)

# Chemiluminescence spectral bands: (center_nm, sigma_nm, power_weight)
# CH* (A^2 Delta - X^2 Pi at 431 nm) and C2* Swan bands (470 nm, 516 nm)
CHEM_BANDS = (
    (431.0, 7.0, 0.60),
    (470.0, 8.0, 0.25),
    (516.0, 7.0, 0.15),
)


@dataclass(frozen=True)
class CandlePreset:
    """Physical and geometric parameters for a steady laminar candle flame."""

    name: str
    fuel_name: str
    mass_burn_rate_kg_s: float        # kg / s
    heat_of_combustion_J_kg: float    # J / kg
    fuel_molar_mass_kg_mol: float     # kg / mol
    stoich_air_fuel_mol: float        # mol air / mol fuel
    d0_eff_m2_s: float                # Effective binary diffusivity at T0 [m^2/s]
    t_roper_K: float                  # Roper characteristic flame temp [K]
    wick_base_offset_m: float         # Effective wick-evaporation height offset [m]
    wick_height_m: float              # Exposed wick length above base [m]
    wick_radius_m: float              # Wick radius [m]
    sheet_max_radius_m: float         # Max stoichiometric flame-sheet radius [m]
    t_sheet_peak_K: float             # Peak stoichiometric reaction-sheet temp [K]
    dt_tip_K: float                   # Temperature drop from peak to tip [K]
    dt_base_K: float                  # Temperature drop near cool wax base [K]
    t_wick_vapor_K: float             # Vapor/pyrolysis temperature at wick base [K]
    soot_fv_peak: float               # Peak soot volume fraction [dimensionless]
    chem_power_fraction: float        # Fraction of HRR emitted as CH*/C2* blue [est.]
    domain_radius_m: float            # Computational grid radial extent [m]
    domain_height_m: float            # Computational grid axial extent [m]
    # Reference targets for physical self-check
    ref_radiative_power_W: float
    ref_luminous_flux_lm: float
    ref_horiz_intensity_cd: float
    notes: str


PRESETS: dict[str, CandlePreset] = {
    "PARAFFIN": CandlePreset(
        name="PARAFFIN",
        fuel_name="Paraffin wax (modeled as C25H52)",
        mass_burn_rate_kg_s=0.105e-3 / 60.0,     # Hamins et al. (2005): 0.105 g/min
        heat_of_combustion_J_kg=43.8e6,          # Hamins et al. (2005): 43.8 kJ/g
        fuel_molar_mass_kg_mol=0.35268,          # C25H52
        stoich_air_fuel_mol=38.0 * 4.76,         # 180.88 mol air / mol C25H52
        d0_eff_m2_s=1.70e-5,                     # Effective wax-vapor/air D0 at 298 K
        t_roper_K=1500.0,                        # Roper (1977) characteristic temp
        wick_base_offset_m=0.0070,               # Distributed wick evaporation offset
        wick_height_m=0.0080,                    # 8 mm braided cotton wick
        wick_radius_m=0.00075,                   # 1.5 mm diameter
        sheet_max_radius_m=0.0058,               # 11.6 mm outer sheet (~9.3 mm luminous)
        t_sheet_peak_K=1980.0,                   # Peak reaction sheet [1950-2050 K]
        dt_tip_K=300.0,
        dt_base_K=350.0,
        t_wick_vapor_K=750.0,
        soot_fv_peak=5.5e-6,                     # 5.5 ppm (literature range 1-10 ppm)
        chem_power_fraction=4.0e-5,              # Estimated (~3 mW blue base)
        domain_radius_m=0.0120,                  # 12 mm half-width
        domain_height_m=0.0520,                  # 52 mm height
        ref_radiative_power_W=13.1,              # 0.17 * 77 W (Hamins et al. 2005)
        ref_luminous_flux_lm=12.6,               # ~4*pi * 1 cd
        ref_horiz_intensity_cd=1.0,              # ~1 cd standard candle
        notes="Benchmark paraffin taper (21 mm) calibrated to Hamins et al. (2005).",
    ),
    "WAROSOKU": CandlePreset(
        name="WAROSOKU",
        fuel_name="Haze wax / mokuro (modeled as tripalmitin C51H98O6)",
        mass_burn_rate_kg_s=0.180e-3 / 60.0,     # ESTIMATED: 0.18 g/min (medium No.3-5)
        heat_of_combustion_J_kg=38.5e6,          # ESTIMATED: triglyceride ~38-39 kJ/g
        fuel_molar_mass_kg_mol=0.80732,          # C51H98O6
        stoich_air_fuel_mol=72.5 * 4.76,         # 345.1 mol air / mol C51H98O6
        d0_eff_m2_s=1.70e-5,                     # ESTIMATED: same effective D0
        t_roper_K=1500.0,
        wick_base_offset_m=0.0100,               # ESTIMATED: taller hollow washi/igusa wick
        wick_height_m=0.0120,                    # ESTIMATED: 12 mm exposed wick
        wick_radius_m=0.0020,                    # ESTIMATED: 4.0 mm thick hollow wick
        sheet_max_radius_m=0.0076,               # ESTIMATED: 15.2 mm outer (~12.2 mm lum)
        t_sheet_peak_K=1960.0,                   # ESTIMATED: slightly lower for ester fuel
        dt_tip_K=300.0,
        dt_base_K=350.0,
        t_wick_vapor_K=740.0,
        soot_fv_peak=4.6e-6,                     # ESTIMATED: 4.6 ppm (oxygenated wax)
        chem_power_fraction=4.0e-5,              # ESTIMATED
        domain_radius_m=0.0180,                  # 18 mm half-width
        domain_height_m=0.0750,                  # 75 mm height
        ref_radiative_power_W=23.1,              # ESTIMATED: ~0.20 * 115.5 W
        ref_luminous_flux_lm=25.0,               # ESTIMATED: ~4*pi * 2 cd
        ref_horiz_intensity_cd=2.0,              # ESTIMATED: medium warosoku ~2 cd
        notes=(
            "Traditional Japanese warosoku (medium No.3-5); burning rate, soot fv, "
            "and photometric targets are physical estimates due to lack of LII data."
        ),
    ),
}


def trapz_weights(x: np.ndarray) -> np.ndarray:
    """Trapezoidal quadrature weights for an arbitrary 1D monotonic grid."""
    w = np.empty_like(x, dtype=np.float64)
    w[0] = 0.5 * (x[1] - x[0])
    w[-1] = 0.5 * (x[-1] - x[-2])
    w[1:-1] = 0.5 * (x[2:] - x[:-2])
    return w


def planck_radiance(lam_m: float | np.ndarray, temp_K: np.ndarray) -> np.ndarray:
    """Blackbody spectral radiance B_lambda(T) in W / (m^2 * sr * m)."""
    t_safe = np.maximum(temp_K, 1.0)
    x = C2 / (lam_m * t_safe)
    x_clamped = np.minimum(x, 500.0)
    return np.where(x > 500.0, 0.0, C1L / ((lam_m**5) * np.expm1(x_clamped)))


def kappa_unit_fv(lam_m: float | np.ndarray) -> np.ndarray:
    """Soot absorption coefficient per unit f_v [m^-1] (Rayleigh + Hottel-Broughton)."""
    lam = np.asarray(lam_m, dtype=np.float64)
    at_break = (LAM0_M / LAM_BREAK_M) ** ALPHA_VIS
    return np.where(
        lam <= LAM_BREAK_M,
        KAPPA0_SOOT * (LAM0_M / lam) ** ALPHA_VIS,
        KAPPA0_SOOT * at_break * (LAM_BREAK_M / lam) ** ALPHA_IR,
    )


def cie1931_xyz(lam_nm: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Multi-lobe piecewise Gaussian fit to CIE 1931 2-deg CMFs (Wyman et al. 2013)."""
    t1 = (lam_nm - 442.0) * np.where(lam_nm < 442.0, 0.0624, 0.0374)
    t2 = (lam_nm - 599.8) * np.where(lam_nm < 599.8, 0.0264, 0.0323)
    t3 = (lam_nm - 501.1) * np.where(lam_nm < 501.1, 0.0490, 0.0382)
    x = (
        0.362 * np.exp(-0.5 * t1 * t1)
        + 1.056 * np.exp(-0.5 * t2 * t2)
        - 0.065 * np.exp(-0.5 * t3 * t3)
    )

    t1 = (lam_nm - 568.8) * np.where(lam_nm < 568.8, 0.0213, 0.0247)
    t2 = (lam_nm - 530.9) * np.where(lam_nm < 530.9, 0.0613, 0.0322)
    y = 0.821 * np.exp(-0.5 * t1 * t1) + 0.286 * np.exp(-0.5 * t2 * t2)

    t1 = (lam_nm - 437.0) * np.where(lam_nm < 437.0, 0.0845, 0.0278)
    t2 = (lam_nm - 459.0) * np.where(lam_nm < 459.0, 0.0385, 0.0725)
    z = 1.217 * np.exp(-0.5 * t1 * t1) + 0.681 * np.exp(-0.5 * t2 * t2)
    return x, y, z


def roper_flame_height(preset: CandlePreset) -> tuple[float, float]:
    """Compute Roper (1977) diffusion flame height and total candle flame height [m]."""
    n_dot = preset.mass_burn_rate_kg_s / preset.fuel_molar_mass_kg_mol
    v_molar = R_GAS * T_AMBIENT / P_AMBIENT
    q0 = n_dot * v_molar
    h_roper = (
        q0
        / (4.0 * math.pi * preset.d0_eff_m2_s * math.log(1.0 + 1.0 / preset.stoich_air_fuel_mol))
    ) * (T_AMBIENT / preset.t_roper_K) ** 0.67
    return h_roper, h_roper + preset.wick_base_offset_m


def flame_sheet_radius(zeta: np.ndarray, max_radius_m: float) -> np.ndarray:
    """Buoyant Burke-Schumann teardrop reaction-sheet contour r_f(zeta) for zeta in [0, 1]."""
    a, b = 0.45, 1.15
    z_peak = a / (a + b)
    norm = (z_peak**a) * ((1.0 - z_peak) ** b)
    z_clip = np.clip(zeta, 0.0, 1.0)
    raw = np.where((zeta > 0.0) & (zeta < 1.0), (z_clip**a) * ((1.0 - z_clip) ** b) / norm, 0.0)
    return max_radius_m * raw


def build_flame_fields(preset: CandlePreset, res_mm: float) -> dict[str, np.ndarray | dict]:
    """Build axisymmetric (z, r) temperature, soot, emission, and absorption fields."""
    dr = res_mm * 1.0e-3
    dz = dr
    nr = int(round(preset.domain_radius_m / dr))
    nz = int(round(preset.domain_height_m / dz))
    r = (np.arange(nr, dtype=np.float64) + 0.5) * dr
    z = (np.arange(nz, dtype=np.float64) + 0.5) * dz
    R = r[None, :]
    Z = z[:, None]

    h_roper, h_total = roper_flame_height(preset)
    hrr_W = preset.mass_burn_rate_kg_s * preset.heat_of_combustion_J_kg

    zeta = z / h_total
    rf = flame_sheet_radius(zeta, preset.sheet_max_radius_m)  # shape (nz,)
    rf_2d = rf[:, None]
    zeta_2d = zeta[:, None]

    # --- 1. Temperature field T(z, r) [K] ---
    t_sheet = (
        preset.t_sheet_peak_K
        - preset.dt_tip_K * np.clip(zeta, 0.0, 1.0) ** 1.5
        - preset.dt_base_K * np.exp(-np.maximum(zeta, 0.0) / 0.08)
    )
    t_tip = float(preset.t_sheet_peak_K - preset.dt_tip_K)

    # Centerline temperature rises smoothly from vaporizing wick to closed flame tip
    s_denom = 1.0 - math.exp(-((1.0 / 0.38) ** 1.6))
    s_axis = (1.0 - np.exp(-((np.clip(zeta, 0.0, 1.0) / 0.38) ** 1.6))) / s_denom
    t_axis = preset.t_wick_vapor_K + (t_tip - preset.t_wick_vapor_K) * s_axis

    t_sheet_2d = t_sheet[:, None]
    t_axis_2d = t_axis[:, None]

    in_z = (zeta_2d > 0.0) & (zeta_2d < 1.0)
    rf_safe = np.maximum(rf_2d, 1.0e-9)
    rho = np.where(in_z, R / rf_safe, 10.0)

    # Inside reaction sheet: parabolic radial heating from axis to stoichiometric sheet
    t_inside = t_axis_2d + (t_sheet_2d - t_axis_2d) * np.minimum(rho, 1.0) ** 2

    # Outside reaction sheet: natural-convection thermal boundary layer
    delta_t = 0.0022 * (0.6 + 0.8 * np.clip(zeta_2d, 0.0, 1.0) ** 0.25)
    t_outside = T_AMBIENT + (t_sheet_2d - T_AMBIENT) * np.exp(
        -(np.maximum(R - rf_2d, 0.0) / delta_t) ** 1.5
    )
    temp_K = np.where(R <= rf_2d, t_inside, t_outside)

    # Laminar buoyant thermal plume above flame tip (z >= h_total)
    z_above = np.maximum(Z - h_total, 0.0)
    l_plume = 0.45 * h_total
    t_plume_axis = T_AMBIENT + (t_tip - T_AMBIENT) / (1.0 + z_above / l_plume)
    delta_plume = 0.0022 * 1.4 + 0.14 * z_above
    t_plume = T_AMBIENT + (t_plume_axis - T_AMBIENT) * np.exp(-((R / delta_plume) ** 1.6))
    temp_K = np.where(zeta_2d < 1.0, temp_K, t_plume)

    # Solid wick mask
    wick_mask = (R <= preset.wick_radius_m) & (Z <= preset.wick_height_m)
    temp_K = np.where(wick_mask, preset.t_wick_vapor_K, temp_K)

    # --- 2. Soot volume fraction field f_v(z, r) [dimensionless] ---
    # Axial inception above wick base and oxidation burnout near tip
    g_z_inc = 1.0 / (1.0 + np.exp(-(zeta_2d - 0.24) / 0.055))
    g_z_ox = 1.0 / (1.0 + np.exp((zeta_2d - 0.86) / 0.065))
    g_z_tip = np.clip((1.0 - zeta_2d) / 0.06, 0.0, 1.0)
    g_z = np.where(in_z, g_z_inc * g_z_ox * g_z_tip, 0.0)

    # Sharp radial oxidation cutoff inside stoichiometric sheet
    g_outer = 1.0 / (1.0 + np.exp((rho - 0.80) / 0.032))
    g_outer = np.where(rho < 0.93, g_outer, 0.0)

    # Dark-zone inner fuel-vapor cone shrinking to axis around zeta = 0.36
    rho_dark = 0.78 * (1.0 - zeta_2d / 0.36)
    g_inner = 1.0 / (1.0 + np.exp(-(rho - rho_dark) / 0.08))

    # Mild annular peak in lower-mid luminous mantle as observed in LII diagnostics
    annular_boost = 1.0 + 0.20 * (np.minimum(rho, 0.85) ** 2) * np.exp(
        -(((zeta_2d - 0.45) / 0.22) ** 2)
    )
    soot_raw = g_z * g_outer * g_inner * annular_boost
    soot_raw = np.where(wick_mask, 0.0, soot_raw)
    soot_max = float(soot_raw.max())
    soot_fv = preset.soot_fv_peak * (soot_raw / max(soot_max, 1.0e-30))

    # --- 3. Chemiluminescence spatial field (blue base & thin outer rim) ---
    sigma_r_chem = 0.00045  # 0.45 mm thin reaction layer
    shell_chem = np.exp(-0.5 * ((R - rf_2d) / sigma_r_chem) ** 2)
    quench_base = 1.0 - np.exp(-((zeta_2d / 0.03) ** 2))
    axial_chem = 0.85 * np.exp(-((zeta_2d / 0.28) ** 2)) + 0.15 * np.exp(
        -((zeta_2d / 0.55) ** 2)
    )
    w_chem = np.where(in_z & (~wick_mask), shell_chem * quench_base * axial_chem, 0.0)

    dV = 2.0 * math.pi * R * dr * dz
    chem_vol_norm = float(np.sum(w_chem * dV))
    p_chem_W = preset.chem_power_fraction * hrr_W
    # Total volumetric chemiluminescence emission integrated over spectrum [W / (m^3 * sr)]
    j_chem_tot = (p_chem_W / (4.0 * math.pi * max(chem_vol_norm, 1.0e-30))) * w_chem

    # --- 4. Spectral integration: visible XYZ/RGB & broadband bolometric ---
    lam_vis_nm = np.linspace(380.0, 780.0, 81)
    lam_vis_m = lam_vis_nm * 1.0e-9
    w_vis_m = trapz_weights(lam_vis_m)
    xbar, ybar, zbar = cie1931_xyz(lam_vis_nm)
    k_vis_unit = kappa_unit_fv(lam_vis_m)

    # Normalized chemiluminescence spectral profile g_chem(lambda) [m^-1]
    g_chem_spec = np.zeros_like(lam_vis_m)
    for center_nm, sigma_nm, weight in CHEM_BANDS:
        band = np.exp(-0.5 * ((lam_vis_nm - center_nm) / sigma_nm) ** 2)
        band /= float(np.sum(band * w_vis_m))
        g_chem_spec += weight * band

    j_X = np.zeros((nz, nr), dtype=np.float64)
    j_Y = np.zeros((nz, nr), dtype=np.float64)
    j_Z = np.zeros((nz, nr), dtype=np.float64)
    num_ky = np.zeros((nz, nr), dtype=np.float64)
    den_ky = np.zeros((nz, nr), dtype=np.float64)

    for i in range(lam_vis_m.size):
        lam_i = float(lam_vis_m[i])
        w_i = float(w_vis_m[i])
        k_hat_i = float(k_vis_unit[i])
        b_i = planck_radiance(lam_i, temp_K)
        j_soot_i = soot_fv * k_hat_i * b_i
        j_tot_i = j_soot_i + j_chem_tot * float(g_chem_spec[i])

        j_X += w_i * j_tot_i * float(xbar[i])
        j_Y += w_i * j_tot_i * float(ybar[i])
        j_Z += w_i * j_tot_i * float(zbar[i])

        # Emission-weighted visible absorption coefficient for photopic channel
        wy_soot = w_i * j_soot_i * float(ybar[i])
        num_ky += k_hat_i * wy_soot
        den_ky += wy_soot

    # Convert CIE XYZ volumetric emission to linear Rec.709 RGB [W / (m^3 * sr)]
    j_xyz = np.stack([j_X, j_Y, j_Z], axis=-1)
    emission_rgb = np.einsum("ij,...j->...i", XYZ_TO_REC709, j_xyz)
    emission_rgb = np.maximum(emission_rgb, 0.0)

    # Channel and photopic soot absorption coefficients [m^-1]
    kappa_vis = soot_fv * KAPPA0_SOOT
    kappa_rgb = soot_fv[..., None] * kappa_unit_fv(LAM_RGB_M)[None, None, :]
    k_fallback = float(kappa_unit_fv(585.0e-9))
    kappa_y = soot_fv * np.where(den_ky > 1.0e-20, num_ky / np.maximum(den_ky, 1.0e-30), k_fallback)

    # Broadband (0.38 um to 30 um) bolometric soot emission & Planck-mean absorption
    lam_bol_m = np.geomspace(0.38e-6, 30.0e-6, 120)
    w_bol_m = trapz_weights(lam_bol_m)
    k_bol_unit = kappa_unit_fv(lam_bol_m)

    j_bol_unit = np.zeros((nz, nr), dtype=np.float64)
    b_bol = np.zeros((nz, nr), dtype=np.float64)
    for i in range(lam_bol_m.size):
        lam_i = float(lam_bol_m[i])
        w_i = float(w_bol_m[i])
        b_i = planck_radiance(lam_i, temp_K)
        j_bol_unit += w_i * float(k_bol_unit[i]) * b_i
        b_bol += w_i * b_i

    j_bol = soot_fv * j_bol_unit + j_chem_tot
    kappa_planck = soot_fv * (j_bol_unit / np.maximum(b_bol, 1.0e-30))

    # Optically thin diagnostics for comparison
    p_rad_thin_W = float(4.0 * math.pi * np.sum(j_bol * dV))

    return {
        "r_m": r,
        "z_m": z,
        "dr_m": dr,
        "dz_m": dz,
        "h_roper_m": h_roper,
        "h_total_m": h_total,
        "hrr_W": hrr_W,
        "p_rad_thin_W": p_rad_thin_W,
        "temperature_K": temp_K,
        "soot_fv": soot_fv,
        "emission_rgb": emission_rgb,
        "emission_y": j_Y,
        "emission_bol": j_bol,
        "kappa_vis": kappa_vis,
        "kappa_rgb": kappa_rgb,
        "kappa_y": kappa_y,
        "kappa_planck": kappa_planck,
        "wick_mask": wick_mask,
    }


def integrate_horizontal_ortho(fields: dict) -> tuple[np.ndarray, float]:
    """Orthographic horizontal line-of-sight radiative transfer (with self-absorption).

    Returns:
        ortho_rgb: (nz, 2*nr, 3) linear Rec.709 radiance [W / (m^2 * sr)]
        horiz_intensity_cd: horizontal luminous intensity [cd]
    """
    r = fields["r_m"]
    dr = float(fields["dr_m"])
    dz = float(fields["dz_m"])
    nr = r.size
    nz = fields["z_m"].size

    # Pack RGB + photopic Y into 4 channels for a single vectorized march
    j_4 = np.concatenate([fields["emission_rgb"], fields["emission_y"][..., None]], axis=-1)
    k_4 = np.concatenate([fields["kappa_rgb"], fields["kappa_y"][..., None]], axis=-1)

    # Solid wick blocks light passing behind it along rays
    wick = fields["wick_mask"][..., None]
    k_4 = np.where(wick, 1.0e5, k_4)

    nx = 2 * nr
    x_coords = (np.arange(nx, dtype=np.float64) - nr + 0.5) * dr
    r_max = float(r[-1])

    L_half = np.zeros((nz, nr, 4), dtype=np.float64)
    trans = np.ones((nz, nr, 4), dtype=np.float64)

    for x_i in x_coords:
        rad = np.hypot(x_i, r)
        valid = rad <= r_max
        if not np.any(valid):
            continue
        u = rad / dr - 0.5
        i0 = np.clip(np.floor(u).astype(np.int32), 0, nr - 2)
        frac = np.clip(u - i0, 0.0, 1.0)[None, :, None]
        v_mask = valid[None, :, None]

        j_step = ((1.0 - frac) * j_4[:, i0, :] + frac * j_4[:, i0 + 1, :]) * v_mask
        k_step = ((1.0 - frac) * k_4[:, i0, :] + frac * k_4[:, i0 + 1, :]) * v_mask

        dtau = k_step * dr
        att = np.exp(-dtau)
        phi = np.where(dtau > 1.0e-6, -np.expm1(-dtau) / np.where(dtau > 1.0e-6, dtau, 1.0), 1.0 - 0.5 * dtau)
        L_half += trans * (j_step * dr * phi)
        trans *= att

    L_full = np.concatenate([L_half[:, ::-1, :], L_half], axis=1)
    ortho_rgb = L_full[..., :3]
    ortho_y = L_full[..., 3]
    horiz_intensity_cd = float(K_M * np.sum(ortho_y) * dr * dz)
    return ortho_rgb, horiz_intensity_cd


def integrate_polar_totals(fields: dict, n_angles: int = 8) -> tuple[float, float]:
    """Compute total luminous flux [lm] and total radiative power [W] via Gauss-Legendre
    quadrature over polar angle mu = cos(theta) in [-1, 1], including self-absorption.
    """
    r = fields["r_m"]
    z = fields["z_m"]
    dr = float(fields["dr_m"])
    dz = float(fields["dz_m"])
    nr = r.size
    nz = z.size
    r_max = float(r[-1])
    z_min, z_max = float(z[0]), float(z[-1])
    z_center = 0.5 * (z_min + z_max)
    h_half = 0.5 * (z_max - z_min)

    # 2 channels: photopic Y and broadband bolometric
    j_2 = np.stack([fields["emission_y"], fields["emission_bol"]], axis=-1)
    k_2 = np.stack([fields["kappa_y"], fields["kappa_planck"]], axis=-1)
    k_2 = np.where(fields["wick_mask"][..., None], 1.0e5, k_2)

    # Use <= 0.25 mm quadrature spacing for fast, <0.5% accurate angular integrals
    h_q = max(dr, 2.5e-4)
    mu_nodes, mu_weights = np.polynomial.legendre.leggauss(n_angles)

    flux_lm = 0.0
    p_rad_W = 0.0

    for mu, w_mu in zip(mu_nodes, mu_weights):
        cos_t = float(mu)
        sin_t = math.sqrt(max(0.0, 1.0 - cos_t * cos_t))

        v_max = r_max * abs(cos_t) + h_half * sin_t + h_q
        s_max = r_max * sin_t + h_half * abs(cos_t) + h_q

        nu = max(1, int(math.ceil(r_max / h_q)))
        nv = max(1, int(math.ceil(2.0 * v_max / h_q)))
        ns = max(1, int(math.ceil(2.0 * s_max / h_q)))

        u_grid = (np.arange(nu, dtype=np.float64) + 0.5) * h_q
        v_grid = (np.arange(nv, dtype=np.float64) - 0.5 * nv + 0.5) * h_q
        # Front-to-back march from +s_max (toward observer) down to -s_max
        s_grid = ((ns - 1 - np.arange(ns, dtype=np.float64)) - 0.5 * ns + 0.5) * h_q

        L_plane = np.zeros((nv, nu, 2), dtype=np.float64)
        trans = np.ones((nv, nu, 2), dtype=np.float64)
        v_col = v_grid[:, None]
        u_row = u_grid[None, :]

        for s_i in s_grid:
            z_pos = z_center + s_i * cos_t + v_col * sin_t
            z_ok = (z_pos >= z_min) & (z_pos <= z_max)
            if not np.any(z_ok):
                continue
            x_pos = s_i * sin_t - v_col * cos_t
            r_pos = np.hypot(x_pos, u_row)
            valid = z_ok & (r_pos <= r_max)
            if not np.any(valid):
                continue

            uz = (z_pos - z_min) / dz
            ur = (r_pos - float(r[0])) / dr
            iz0 = np.clip(np.floor(uz).astype(np.int32), 0, nz - 2)
            ir0 = np.clip(np.floor(ur).astype(np.int32), 0, nr - 2)
            fz = np.clip(uz - iz0, 0.0, 1.0)[..., None]
            fr = np.clip(ur - ir0, 0.0, 1.0)[..., None]
            vm = valid[..., None]

            # Bilinear interpolation on (nz, nr, 2)
            j00 = j_2[iz0, ir0]
            j01 = j_2[iz0, ir0 + 1]
            j10 = j_2[iz0 + 1, ir0]
            j11 = j_2[iz0 + 1, ir0 + 1]
            j_step = (
                (1.0 - fz) * ((1.0 - fr) * j00 + fr * j01)
                + fz * ((1.0 - fr) * j10 + fr * j11)
            ) * vm

            k00 = k_2[iz0, ir0]
            k01 = k_2[iz0, ir0 + 1]
            k10 = k_2[iz0 + 1, ir0]
            k11 = k_2[iz0 + 1, ir0 + 1]
            k_step = (
                (1.0 - fz) * ((1.0 - fr) * k00 + fr * k01)
                + fz * ((1.0 - fr) * k10 + fr * k11)
            ) * vm

            dtau = k_step * h_q
            att = np.exp(-dtau)
            phi = np.where(
                dtau > 1.0e-6,
                -np.expm1(-dtau) / np.where(dtau > 1.0e-6, dtau, 1.0),
                1.0 - 0.5 * dtau,
            )
            L_plane += trans * (j_step * h_q * phi)
            trans *= att

        # Factor of 2 accounts for symmetric u < 0 half-plane
        area_elem = 2.0 * h_q * h_q
        I_v_mu = K_M * float(np.sum(L_plane[..., 0])) * area_elem
        I_rad_mu = float(np.sum(L_plane[..., 1])) * area_elem

        flux_lm += 2.0 * math.pi * float(w_mu) * I_v_mu
        p_rad_W += 2.0 * math.pi * float(w_mu) * I_rad_mu

    return flux_lm, p_rad_W


def linear_to_srgb_u8(rgb: np.ndarray) -> np.ndarray:
    """Convert linear Rec.709 RGB in [0, 1] to 8-bit sRGB."""
    x = np.clip(rgb, 0.0, 1.0)
    srgb = np.where(x <= 0.0031308, 12.92 * x, 1.055 * (x ** (1.0 / 2.4)) - 0.055)
    return np.clip(np.rint(srgb * 255.0), 0.0, 255.0).astype(np.uint8)


def render_preview_png(ortho_rgb: np.ndarray, res_mm: float, preset_name: str, out_path: Path) -> None:
    """Save side-by-side linear and log exposure orthographic preview with 10 mm scale bar."""
    # Flip vertically so z increases upward in image coordinates
    img_lin_phys = ortho_rgb[::-1].copy()
    h_px, w_px, _ = img_lin_phys.shape

    # Left panel: linear exposure (0.80 * peak maps to 1.0 so bright core is warm yellow-white)
    peak = max(float(img_lin_phys.max()), 1.0e-12)
    lin_rgb = np.clip(img_lin_phys / (0.80 * peak), 0.0, 1.0)

    # Right panel: logarithmic exposure over 3.5 decades preserving chromaticity
    m_val = np.max(img_lin_phys, axis=-1, keepdims=True)
    dyn_range = 3000.0
    floor = peak / dyn_range
    log_scale = np.clip(np.log1p(m_val / floor) / math.log1p(dyn_range), 0.0, 1.0)
    log_rgb = np.where(m_val > 0.0, img_lin_phys * (log_scale / np.maximum(m_val, 1.0e-30)), 0.0)

    left_u8 = linear_to_srgb_u8(lin_rgb)
    right_u8 = linear_to_srgb_u8(log_rgb)

    # Upscale only if coarse grid makes panel narrower than 240 px
    scale = max(1, int(math.ceil(240 / w_px)))
    pw, ph = w_px * scale, h_px * scale
    left_im = Image.fromarray(left_u8, mode="RGB").resize((pw, ph), Image.Resampling.BILINEAR)
    right_im = Image.fromarray(right_u8, mode="RGB").resize((pw, ph), Image.Resampling.BILINEAR)

    header_h = 26
    gap_w = 12
    canvas = Image.new("RGB", (2 * pw + gap_w, ph + header_h), (16, 16, 18))
    canvas.paste(left_im, (0, header_h))
    canvas.paste(right_im, (pw + gap_w, header_h))

    draw = ImageDraw.Draw(canvas)
    draw.rectangle([(pw, header_h), (pw + gap_w - 1, ph + header_h - 1)], fill=(36, 36, 40))
    draw.text((8, 7), f"{preset_name} | Linear", fill=(220, 220, 220))
    draw.text((pw + gap_w + 8, 7), "Log (3.5 dec)", fill=(220, 220, 220))

    # 10 mm horizontal scale bar in bottom-right of left panel
    bar_px = max(1, int(round((10.0 / res_mm) * scale)))
    margin = 14
    x1 = pw - margin
    x0 = max(margin, x1 - bar_px)
    y_bar = header_h + ph - margin
    draw.line([(x0, y_bar), (x1, y_bar)], fill=(240, 240, 240), width=2)
    draw.line([(x0, y_bar - 4), (x0, y_bar + 4)], fill=(240, 240, 240), width=1)
    draw.line([(x1, y_bar - 4), (x1, y_bar + 4)], fill=(240, 240, 240), width=1)
    draw.text((x0, y_bar - 16), "10 mm", fill=(240, 240, 240))

    canvas.save(out_path)


def run_self_check(
    preset: CandlePreset, p_rad_W: float, flux_lm: float, horiz_cd: float
) -> tuple[bool, dict]:
    """Compare integrated physical totals against reference values; fail if off by >2x."""
    checks = {
        "total_radiative_power_W": (p_rad_W, preset.ref_radiative_power_W, "W"),
        "luminous_flux_lm": (flux_lm, preset.ref_luminous_flux_lm, "lm"),
        "horizontal_luminous_intensity_cd": (horiz_cd, preset.ref_horiz_intensity_cd, "cd"),
    }
    report: dict[str, dict] = {}
    all_ok = True
    print(f"\n=== Self-Check ({preset.name}) ===")
    for key, (val, ref, unit) in checks.items():
        ratio = val / ref
        pct = (ratio - 1.0) * 100.0
        ok = 0.5 <= ratio <= 2.0
        all_ok = all_ok and ok
        report[key] = {
            "computed": round(val, 4),
            "reference": ref,
            "unit": unit,
            "ratio": round(ratio, 4),
            "diff_percent": round(pct, 2),
            "pass": ok,
        }
        status = "OK" if ok else "FAIL (>2x)"
        print(
            f"  {key:34s}: {val:8.3f} {unit:2s} vs ref {ref:6.2f} {unit:2s} "
            f"({pct:+6.1f}%, ratio={ratio:.2f}x) [{status}]"
        )
    print(f"SELF-CHECK: {'PASS' if all_ok else 'FAIL'}")
    return all_ok, report


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Generate physical axisymmetric candle flame emission & absorption fields."
    )
    parser.add_argument(
        "--preset",
        type=str.upper,
        choices=sorted(PRESETS.keys()),
        default="PARAFFIN",
        help="Candle parameter preset (PARAFFIN or WAROSOKU). Default: PARAFFIN.",
    )
    parser.add_argument(
        "--res",
        type=float,
        default=0.1,
        help="Grid resolution dr = dz in mm. Default: 0.1 mm.",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=Path("out"),
        help="Output directory for .npz, .json, and .png files. Default: ./out.",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    if args.res <= 0.0:
        print("Error: --res must be positive.", file=sys.stderr)
        return 2

    preset = PRESETS[args.preset]
    args.out.mkdir(parents=True, exist_ok=True)
    stem = f"candle-flame-{preset.name.lower()}"

    print(f"Computing {preset.name} flame at {args.res:.3f} mm resolution...")
    fields = build_flame_fields(preset, args.res)
    ortho_rgb, horiz_cd = integrate_horizontal_ortho(fields)
    flux_lm, p_rad_W = integrate_polar_totals(fields, n_angles=8)

    # Measure effective luminous diameter where soot_fv > 10% of peak
    lum_mask = fields["soot_fv"] > 0.10 * preset.soot_fv_peak
    max_lum_diam_mm = (
        2.0 * float(np.max(fields["r_m"][np.any(lum_mask, axis=0)])) * 1e3
        if np.any(lum_mask)
        else 0.0
    )

    ok, check_report = run_self_check(preset, p_rad_W, flux_lm, horiz_cd)

    meta = {
        "preset": preset.name,
        "resolution_mm": args.res,
        "coordinate_system": "axisymmetric_cylindrical_r_z",
        "grid_shape_nz_nr": [int(fields["z_m"].size), int(fields["r_m"].size)],
        "units": {
            "r_m": "m",
            "z_m": "m",
            "temperature_K": "K",
            "soot_fv": "dimensionless",
            "emission_rgb": "W / (m^3 * sr) in linear Rec.709 (D65)",
            "emission_y": "W / (m^3 * sr) CIE Y (multiply by 683 for cd / m^3)",
            "kappa_vis": "m^-1 at 550 nm",
            "kappa_rgb": "m^-1 at [610, 545, 460] nm",
            "kappa_planck": "m^-1 Planck-mean (0.38-30 um)",
            "ortho_radiance_rgb": "W / (m^2 * sr) in linear Rec.709 (D65)",
        },
        "constants": {
            "K_m_lm_per_W": K_M,
            "E_m_soot": E_M_SOOT,
            "hottel_broughton_alpha_vis": ALPHA_VIS,
            "hottel_broughton_alpha_IR": ALPHA_IR,
        },
    }

    npz_path = args.out / f"{stem}.npz"
    np.savez_compressed(
        npz_path,
        r_m=fields["r_m"].astype(np.float64),
        z_m=fields["z_m"].astype(np.float64),
        temperature_K=fields["temperature_K"].astype(np.float32),
        soot_fv=fields["soot_fv"].astype(np.float32),
        emission_rgb=fields["emission_rgb"].astype(np.float32),
        emission_y=fields["emission_y"].astype(np.float32),
        kappa_vis=fields["kappa_vis"].astype(np.float32),
        kappa_rgb=fields["kappa_rgb"].astype(np.float32),
        kappa_planck=fields["kappa_planck"].astype(np.float32),
        wick_mask=fields["wick_mask"].astype(np.bool_),
        ortho_radiance_rgb=ortho_rgb.astype(np.float32),
        meta=np.array(json.dumps(meta, ensure_ascii=False)),
    )

    summary = {
        "preset": preset.name,
        "resolution_mm": args.res,
        "parameters": asdict(preset),
        "derived_geometry": {
            "roper_flame_height_mm": round(float(fields["h_roper_m"]) * 1e3, 2),
            "total_flame_height_mm": round(float(fields["h_total_m"]) * 1e3, 2),
            "max_sheet_diameter_mm": round(2.0 * preset.sheet_max_radius_m * 1e3, 2),
            "max_luminous_diameter_mm": round(max_lum_diam_mm, 2),
        },
        "totals": {
            "heat_release_rate_W": round(float(fields["hrr_W"]), 3),
            "radiative_power_thin_W": round(float(fields["p_rad_thin_W"]), 3),
            "total_radiative_power_W": round(p_rad_W, 3),
            "radiative_fraction": round(p_rad_W / float(fields["hrr_W"]), 4),
            "luminous_flux_lm": round(flux_lm, 3),
            "horizontal_luminous_intensity_cd": round(horiz_cd, 4),
            "luminous_efficacy_lm_per_W_hrr": round(flux_lm / float(fields["hrr_W"]), 4),
        },
        "self_check": {
            "pass": ok,
            "metrics": check_report,
        },
    }
    json_path = args.out / f"{stem}.json"
    json_path.write_text(json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    png_path = args.out / f"{stem}.png"
    render_preview_png(ortho_rgb, args.res, preset.name, png_path)

    print(f"Wrote: {npz_path}")
    print(f"Wrote: {json_path}")
    print(f"Wrote: {png_path}")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
