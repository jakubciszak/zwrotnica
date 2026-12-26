'use strict';
// Content authoring/deployment CLI. No HTTP upload endpoint or code execution
// from content; the operator stages a validated pack through their usual SSH
// deployment path. The current manifest is replaced atomically, last.
const fs=require('node:fs');
const path=require('node:path');
const {randomBytes}=require('node:crypto');
const {spawnSync}=require('node:child_process');
const {regionPostcards,postcardLimits,postcardManifestOK,postcardRevisionPayload}=require('../country-map.js');
const {boundedFile,digest,checkManifest,checkAsset}=require('./public-postcards.cjs');
const scenes=regions=>Object.values(regions).flatMap(country=>Object.values(country).flatMap(region=>region.places.map(place=>place[0])));
function writeAtomic(target,bytes){
    const temp=target+'.tmp-'+randomBytes(8).toString('hex');
    let fd;
    try{fd=fs.openSync(temp,'wx',0o644);fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;fs.renameSync(temp,target);}
    finally{if(fd!==undefined)fs.closeSync(fd);try{fs.unlinkSync(temp);}catch{}}
}
function exportBundled(dest,repo=path.join(__dirname,'..')){
    fs.mkdirSync(dest,{recursive:false});
    fs.writeFileSync(path.join(dest,'regions.json'),JSON.stringify(regionPostcards,null,2)+'\n');
    for(const scene of scenes(regionPostcards))fs.copyFileSync(path.join(repo,'postcard-'+scene+'.webp'),path.join(dest,'postcard-'+scene+'.webp'));
}
function prepare(source,dest,{decode=true}={}){
    const regions=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(boundedFile(path.join(source,'regions.json'),postcardLimits.manifest)));
    // Validate the shape and ids BEFORE constructing any source paths.
    const all=scenes(regions);
    const provisional={schema:1,revision:'0'.repeat(64),regions,assets:Object.fromEntries(all.map(id=>[id,{sha256:'0'.repeat(64),size:30}]))};
    if(!postcardManifestOK(provisional))throw Error('invalid regions.json');
    const assets={},files=new Map();
    for(const scene of all){
        const input=path.join(source,'postcard-'+scene+'.webp');
        const bytes=boundedFile(input,postcardLimits.image),sha=digest(bytes);
        checkAsset(bytes,sha);
        if(decode){
            // dwebp must be installed on the content authoring machine. Decode
            // the actual file; a syntactically valid header is not sufficient.
            const result=spawnSync('dwebp',[input,'-o','/dev/null'],{timeout:10000,stdio:'ignore'});
            if(result.error||result.status!==0)throw Error('dwebp could not decode '+scene+' (install WebP tools)');
        }
        assets[scene]={sha256:sha,size:bytes.length};files.set(sha,bytes);
    }
    const manifest={schema:1,revision:'',regions,assets};manifest.revision=digest(postcardRevisionPayload(manifest));
    const bytes=Buffer.from(JSON.stringify(manifest,null,2)+'\n');checkManifest(bytes);
    fs.mkdirSync(dest,{recursive:false});fs.mkdirSync(path.join(dest,'assets'));
    for(const [sha,data] of files)writeAtomic(path.join(dest,'assets',sha+'.webp'),data);
    writeAtomic(path.join(dest,'manifest.json'),bytes);
    return manifest.revision;
}
function verifyPack(pack,manifestPath=path.join(pack,'manifest.json')){
    const raw=boundedFile(manifestPath,postcardLimits.manifest),manifest=checkManifest(raw);
    const images=new Map();
    for(const asset of Object.values(manifest.assets))if(!images.has(asset.sha256)){
        const bytes=boundedFile(path.join(pack,'assets',asset.sha256+'.webp'),postcardLimits.image);
        images.set(asset.sha256,checkAsset(bytes,asset.sha256,asset.size));
    }
    return {raw,manifest,images};
}
function publish(pack,root){
    // No writes occur before validating the entire staged pack.
    const {raw,manifest,images}=verifyPack(pack);
    fs.mkdirSync(path.join(root,'assets'),{recursive:true});fs.mkdirSync(path.join(root,'revisions'),{recursive:true});
    for(const [sha,data] of images){
        const dest=path.join(root,'assets',sha+'.webp');
        // Content addresses are immutable; the file can be safely reused.
        if(fs.existsSync(dest))checkAsset(boundedFile(dest,postcardLimits.image),sha,data.length);
        else writeAtomic(dest,data);
    }
    const revisionPath=path.join(root,'revisions',manifest.revision+'.json');
    if(fs.existsSync(revisionPath)){if(checkManifest(boundedFile(revisionPath,postcardLimits.manifest)).revision!==manifest.revision)throw Error('revision path mismatch');}
    else writeAtomic(revisionPath,raw);
    writeAtomic(path.join(root,'manifest.json'),raw);
    return manifest.revision;
}
function rollback(root,revision){
    if(!/^[a-f0-9]{64}$/.test(revision))throw Error('invalid revision');
    const {raw,manifest}=verifyPack(root,path.join(root,'revisions',revision+'.json'));
    if(manifest.revision!==revision)throw Error('revision path mismatch');
    writeAtomic(path.join(root,'manifest.json'),raw);
    return revision;
}
if(require.main===module){
    const [cmd,a,b]=process.argv.slice(2);
    try{
        if(cmd==='export'&&a&&!b)exportBundled(a);
        else if(cmd==='prepare'&&a&&b)console.log(prepare(a,b));
        else if(cmd==='verify'&&a&&!b)console.log(verifyPack(a).manifest.revision);
        else if(cmd==='publish'&&a&&b)console.log(publish(a,b));
        else if(cmd==='rollback'&&a&&b)console.log(rollback(a,b));
        else throw Error('usage: export AUTHOR_DIR | prepare AUTHOR_DIR PACK_DIR | verify PACK_DIR | publish PACK_DIR CONTENT_ROOT | rollback CONTENT_ROOT REVISION');
    }catch(error){console.error(error.message);process.exitCode=1;}
}
module.exports={exportBundled,prepare,verifyPack,publish,rollback};
