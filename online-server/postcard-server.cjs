'use strict';
const http=require('node:http');
const {routePostcards}=require('./public-postcards.cjs');
// Isolated content-only process: no player database, tokens, cookies, or
// request logging. Route only the exact public content endpoints from Caddy.
function createPostcardServer({root='/data/postcards',allowedOrigins=['https://jakubciszak.github.io','https://appassets.androidplatform.net','https://zwrotnica.miedzykodem.dev']}={}){
    const server=http.createServer({requestTimeout:10000,headersTimeout:5000},(req,res)=>{
        res.setHeader('content-type','application/json; charset=utf-8');res.setHeader('cache-control','no-store');res.setHeader('x-content-type-options','nosniff');res.setHeader('referrer-policy','no-referrer');res.setHeader('vary','Origin');
        const send=(status,value)=>{res.statusCode=status;res.end(JSON.stringify(value));};
        const origin=req.headers.origin;
        if(origin){if(!allowedOrigins.includes(origin))return send(403,{error:'origin_not_allowed'});res.setHeader('access-control-allow-origin',origin);}
        if(!routePostcards(req,res,send,root))send(404,{error:'not_found'});
    });
    server.maxRequestsPerSocket=256;
    return server;
}
if(require.main===module)createPostcardServer({root:process.env.POSTCARD_ROOT||'/data/postcards'}).listen(Number(process.env.PORT||8080),'0.0.0.0',()=>console.log('Switchyard postcard service ready'));
module.exports={createPostcardServer};
