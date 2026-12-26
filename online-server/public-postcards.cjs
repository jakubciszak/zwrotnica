'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {postcardLimits,postcardManifestOK,postcardRevisionPayload,postcardWebpOK}=require('../country-map.js');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
function boundedFile(file,max){
    const fd=fs.openSync(file,'r');
    try{
        const stat=fs.fstatSync(fd);
        if(!stat.isFile()||stat.size<1||stat.size>max)throw Error('invalid content file size');
        const bytes=Buffer.alloc(stat.size);
        let offset=0;while(offset<bytes.length){const count=fs.readSync(fd,bytes,offset,bytes.length-offset,null);if(!count)throw Error('truncated content file');offset+=count;}
        const extra=Buffer.alloc(1);if(fs.readSync(fd,extra,0,1,null))throw Error('content file grew');
        return bytes;
    }finally{fs.closeSync(fd);}
}
function checkManifest(bytes){
    if(bytes.length>postcardLimits.manifest)throw Error('manifest too large');
    const manifest=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    if(!postcardManifestOK(manifest)||digest(postcardRevisionPayload(manifest))!==manifest.revision)throw Error('invalid manifest');
    return manifest;
}
function checkAsset(bytes,sha,size){
    if((size!==undefined&&bytes.length!==size)||digest(bytes)!==sha||!postcardWebpOK(bytes))throw Error('invalid image asset');
    return bytes;
}
// Public exact routes only. No account lookup, cookies, database mutations,
// player/region parameters or application logging of content requests.
function routePostcards(req,res,send,root){
    if(!req.url.startsWith('/api/v1/postcards'))return false;
    const asset=req.url.match(/^\/api\/v1\/postcards\/assets\/([0-9a-f]{64})\.webp$/)?.[1];
    const manifest=req.url==='/api/v1/postcards/manifest';
    if(req.method!=='GET'||(!asset&&!manifest)){send(404,{error:'not_found'});return true;}
    try{
        if(!root)throw Error('content unavailable');
        const bytes=manifest?boundedFile(path.join(root,'manifest.json'),postcardLimits.manifest):checkAsset(boundedFile(path.join(root,'assets',asset+'.webp'),postcardLimits.image),asset);
        if(manifest)checkManifest(bytes);
        res.setHeader('content-type',manifest?'application/json; charset=utf-8':'image/webp');
        res.setHeader('cache-control',manifest?'no-store':'public, max-age=31536000, immutable');
        res.setHeader('content-length',bytes.length);
        res.end(bytes);
    }catch{send(404,{error:'content_unavailable'});}
    return true;
}
module.exports={boundedFile,digest,checkManifest,checkAsset,routePostcards};
