import test from 'node:test';
import assert from 'node:assert/strict';
import {MOTIFS,WARD_ART,wardSeed} from '../src/studies/toji/ward-art.js';

// The wards in WARD_KEYS order: src/lib/ward-keys.test.ts locks WARD_ART's key order to WARD_KEYS.
const WARDS=Object.keys(WARD_ART);

test('every ward has its own pattern and a short verse in both languages',()=>{
  assert.equal(new Set(WARDS.map(id=>WARD_ART[id].motif)).size,11,'no two wards share a pattern');
  for(const id of WARDS){
    const {motif,verse}=WARD_ART[id];
    assert.equal(typeof MOTIFS[motif],'function',`${id}: ${motif}`);
    for(const lang of ['zh','ja']){
      assert.ok(verse[lang].length>=6&&verse[lang].length<=14,`${id} ${lang}: one line that fits down a phone's edge`);
      assert.ok(!/[A-Za-z0-9]/.test(verse[lang]),`${id} ${lang}: upright Latin text does not sit in a vertical line`);
    }
  }
});

test('pattern tiles are finite, non-empty and stay near their own period',()=>{
  for(const [name,make] of Object.entries(MOTIFS)){
    const tile=make();
    assert.ok(tile.w>0&&tile.h>0&&tile.cell>0,name);
    const points=[...(tile.lines??[]).flat(),...(tile.fills??[]).flat(),...(tile.circles??[]).map(([x,y])=>[x,y])];
    assert.ok(points.length>0,`${name} draws something`);
    for(const [x,y] of points){
      assert.ok(Number.isFinite(x)&&Number.isFinite(y),name);
      assert.ok(x>=-3*tile.w&&x<=4*tile.w&&y>=-3*tile.h&&y<=4*tile.h,`${name}: geometry belongs to the tile`);
    }
    assert.ok(points.some(([x,y])=>x>=0&&x<=tile.w&&y>=0&&y<=tile.h),`${name}: something lands inside the tile`);
  }
});

test('each ward has a seed of its own, the same every time',()=>{
  assert.equal(new Set(WARDS.map(wardSeed)).size,11);
  assert.equal(wardSeed('W_KITA'),wardSeed('W_KITA'));
});
