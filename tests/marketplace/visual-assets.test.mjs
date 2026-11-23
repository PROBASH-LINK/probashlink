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

test('all four public destinations use original artwork; unknown catalogue artwork is retained',()=>{
 for(const id of ['saudi-arabia','qatar','uae','malaysia'])assert.equal(destinationArtwork(id,'original'),'/market/enterprise-v2/'+id+'-v2.webp');
 assert.equal(destinationArtwork('future-country','/editorial/future.webp'),'/editorial/future.webp');
 assert.equal(destinationArtwork('__proto__','safe-fallback'),'safe-fallback');
});
test('existing recruiting categories have relevant consistent artwork without changing catalogue records',()=>{
 const expected={'factory-worker':'industry','petrol-pump':'fuel','plantation-worker':'plantation','service-sector':'hospitality','super-shop':'retail','coffee-shop-worker':'cafe',construction:'construction',driving:'driving',hospitality:'hospitality'};
 for(const [id,image]of Object.entries(expected))assert.equal(jobArtwork(id,'original'),'/market/enterprise-v2/'+image+'-v2.webp');
 assert.equal(jobArtwork('food-delivery-bike','original'),'/market/enterprise-v2/driving-v2.webp');
 assert.equal(jobArtwork('new-service','/editorial/custom.webp'),'/editorial/custom.webp');
});
test('responsive hero and every generated derivative have verifiable provenance and bounded transfer size',async()=>{
 assert.match(heroArtwork.mobile,/hero-mobile-v2.webp$/);assert.match(heroArtwork.desktop,/hero-desktop-v2.webp$/);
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
