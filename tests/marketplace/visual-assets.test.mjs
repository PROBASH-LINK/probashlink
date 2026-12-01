import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import test from 'node:test';
import ts from 'typescript';
import vm from 'node:vm';
import sharp from 'sharp';

const root=new URL('../../',import.meta.url);
const js=ts.transpileModule(readFileSync(new URL('src/components/market/visual-assets.ts',root),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const scope={exports:{}};vm.runInNewContext(js,scope);const {heroArtwork,destinationArtwork,jobArtwork}=scope.exports;
const manifest=JSON.parse(readFileSync(new URL('public/market/enterprise-v2/ASSET-PROVENANCE.json',root),'utf8'));

test('all nine approved destinations resolve to the supplied WebP and legacy art remains addressable',()=>{
 for(const id of ['saudi-arabia','singapore','maldives','kuwait','qatar','italy','portugal','brunei','cyprus']){
   const image=destinationArtwork(id,'original');
   assert.equal(image,'/images/aurora-elite/countries/'+id+'.webp');
   assert.ok(existsSync(new URL('public'+image,root)));
 }
 for(const id of ['uae','malaysia'])assert.equal(destinationArtwork(id,'original'),'/market/enterprise-v2/'+id+'-v2.webp');
 assert.equal(destinationArtwork('future-country','/editorial/future.webp'),'/editorial/future.webp');
 assert.equal(destinationArtwork('__proto__','safe-fallback'),'safe-fallback');
});
test('existing recruiting categories have relevant consistent artwork without changing catalogue records',()=>{
 const expected={'factory-worker':'industry','petrol-pump':'fuel','plantation-worker':'plantation','service-sector':'hospitality','super-shop':'retail','coffee-shop-worker':'cafe',construction:'construction',driving:'driving',hospitality:'hospitality'};
 for(const [id,image]of Object.entries(expected))assert.equal(jobArtwork(id,'original'),'/market/enterprise-v2/'+image+'-v2.webp');
 assert.equal(jobArtwork('food-delivery-bike','original'),'/market/enterprise-v2/driving-v2.webp');
 assert.equal(jobArtwork('new-service','/editorial/custom.webp'),'/editorial/custom.webp');
});
test('existing generated artwork retains verifiable provenance and bounded transfer size',async()=>{
 assert.equal(manifest.assets.length,14);
 let total=0;
 for(const asset of manifest.assets){
   const url=new URL('public/market/enterprise-v2/'+asset.file,root);assert.ok(existsSync(url));
   const bytes=readFileSync(url),m=await sharp(bytes).metadata();total+=bytes.length;
   assert.equal(m.format,'webp');assert.equal(m.width,asset.width);assert.equal(m.height,asset.height);
   assert.equal(bytes.length,asset.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),asset.sha256);
   assert.match(asset.sourceSha256,/^[a-f0-9]{64}$/);assert.ok(asset.prompt.length>100);
   assert.ok(asset.width>=800);assert.ok(bytes.length<180000,asset.file);
 }
 assert.ok(total<1100000);assert.match(manifest.source,/Original imagery generated/);
});

// Decode the actual installed ZIP files and pin their hashes: no accidental recompression or swap.
test('approved desktop/mobile hero and stored alternatives are intact, lightweight WebP assets',async()=>{
 assert.equal(heroArtwork.desktop,'/market/hero/hero-main-desktop.webp');
 assert.equal(heroArtwork.mobile,'/market/hero/hero-main-mobile.webp');
 const approved={
  'hero-main-desktop.webp':['6ae4e7bd5579efb64da3dbe600becbb3b9a5cc256447214af5e1c3cd25ebb751',1672,941],
  'hero-main-mobile.webp':['57f9f1a3a3ac15410c88f8f207851145561ebf6e4094ceef14895dcb35d326e1',800,1000],
  'hero-alternate-career.webp':['51f242435518d30a0c311c5b1bb07593c2187ea114c1661caa0577e5deda2c36'],
  'hero-alternate-platform.webp':['00e0ab60e216a594bba4889c8085fe87993f0b2c93405eaae516f5f3cdf220cf'],
 };
 for(const [file,[hash,width,height]]of Object.entries(approved)){
  const bytes=readFileSync(new URL('public/market/hero/'+file,root));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),hash,file);
  const meta=await sharp(bytes).metadata();assert.equal(meta.format,'webp');
  if(width){assert.equal(meta.width,width);assert.equal(meta.height,height);}
  assert.ok(bytes.length<125000,file);
 }
});
