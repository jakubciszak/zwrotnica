'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=['levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js'].map(x=>fs.readFileSync(path.join(__dirname,'..',x),'utf8')).join('\n');
function game(locale,entries={}){
    const store=new Map(Object.entries(entries)),localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
    const scope=vm.createContext({localStorage,navigator:{language:locale}});
    vm.runInContext(source,scope);
    return {store,run:code=>vm.runInContext(code,scope)};
}
test('explicit locale region defaults to UK or US, otherwise Poland; explicit country survives language changes',()=>{
    for(const [locale,expected] of [['en-GB','gb'],['en-US','us'],['es-US','us'],['en','pl'],['en-CA','pl'],['pl-PL','pl'],['de-DE','pl']]){
        const {run,store}=game(locale);
        assert.equal(run('gameCountry'),expected);
        assert.equal(store.get('zwrotnica:country:v1'),expected);
        run("selectCampaignCountry('gb')");
        assert.equal(game('en-US',Object.fromEntries(store)).run('gameCountry'),'gb');
    }
});
test('migration and country switching keep historic Polish progress and model selection independent',()=>{
    const old={version:1,routes:{city:[{stars:3,points:100}]},last:{id:'city',stage:1},skin:'pt47'};
    const {run,store}=game('en-US',{'zwrotnica:campaigns:v1':JSON.stringify(old)});
    assert.equal(run('gameCountry'),'pl');
    assert.equal(run('loadCampaignProgress().skin'),'pt47');
    assert.equal(run('campaignTotals(loadCampaignProgress()).completed'),1);
    assert.equal(run("selectCampaignCountry('us'); campaignTotals(loadCampaignProgress()).completed"),0);
    run("let p=loadCampaignProgress();awardCampaign(p,'city',0,2,500);p.skin='us-jupiter';saveCampaignProgress(p)");
    assert.equal(run("selectCampaignCountry('gb');campaignTotals(loadCampaignProgress()).completed"),0);
    assert.equal(run("selectCampaignCountry('pl');loadCampaignProgress().skin"),'pt47');
    assert.equal(store.get('zwrotnica:campaigns:v1'),JSON.stringify(old));
    assert.equal(run("selectCampaignCountry('us');loadCampaignProgress().skin"),'us-jupiter');
    assert.equal(run("campaignTotals(loadCampaignProgress()).points"),500);
    assert.equal(run("selectCampaignCountry('bad')"),false);
    assert.equal(run('gameCountry'),'us');
});
test('136 unique seeds, solvable generated boards, sequential gates and local locomotive unlocks',()=>{
    const {run}=game('pl-PL');
    const result=run(`(()=>{
        const seeds=new Set();let routes=0;const models=new Set();
        for(const c of countryList){
            selectCampaignCountry(c.id);
            const p=createCampaignProgress(null);
            if(campaignAvailable(p,'mountain')||campaignAvailable(p,'port'))throw Error('gate');
            for(const campaign of campaignList){
                for(let stage=0;stage<8;stage++){
                    const {seed,board}=campaignBoard(campaign.id,stage);
                    if(seeds.has(seed)||!board.services.length||board.grid.length!==board.w*board.h)throw Error('board');
                    seeds.add(seed);routes++;
                    if(!awardCampaign(p,campaign.id,stage,3,200))throw Error('progress');
                }
            }
            if(collectionCount(p)!==locomotiveCollection.length)throw Error('unlocks');
            for(const m of locomotiveCollection){if(models.has(m.id))throw Error('duplicate');models.add(m.id)}
        }
        return [seeds.size,routes,models.size];
    })()`);
    assert.deepEqual(Array.from(result),[136,136,34]);
    assert.equal(run('Object.keys(locomotiveSpecs).length'),34);
    assert.ok(run('Object.values(locomotiveSpecs).every(s=>s.sources?.length&&s.sources.every(url=>url.startsWith("https://")))'));
    assert.equal(run("locomotiveSpecs.eu160.speed"),160);
    assert.equal(run("locomotiveSpecs['us-bigboy'].effort"),602.2);
    assert.equal(run("locomotiveSpecs['gb-mallard'].speedType"),'Rekord historyczny');
});

test('new freight rewards depend on route milestones not currency, and old saves keep their choice',()=>{
    for(const [country,old,models] of [
        ['pl','et22',['ty51','et21','st44']],
        ['gb','gb-class43',['gb-8f','gb-class92','gb-class99']],
        ['us','us-sd40',['us-up428','us-it1565','us-et44']],
    ]){
        const {run}=game('pl-PL');
        run("selectCampaignCountry('"+country+"')");
        const results=run(`(()=>{
            const ids=${JSON.stringify(models)},old=${JSON.stringify(old)},milestones=gameCountry==='pl'?[48,64,72]:[12,19,22];
            const p=createCampaignProgress(null),state=[];
            for(const campaign of campaignList)for(let stage=0;stage<8;stage++){
                const award=awardCampaign(p,campaign.id,stage,1,1);
                const n=campaignTotals(p).completed;
                if(milestones.flatMap(m=>[m-1,m]).includes(n))state.push(ids.map(id=>locomotiveProgress(locomotiveById(id),p).unlocked));
                if(milestones.includes(n)&&!award.unlocks.includes(ids[milestones.indexOf(n)]))throw Error('missing new reward');
            }
            p.skin=old;
            if(createCampaignProgress(JSON.parse(JSON.stringify(p))).skin!==old)throw Error('old skin lost');
            for(const id of ids){
                p.skin=id;
                if(createCampaignProgress(JSON.parse(JSON.stringify(p))).skin!==id)throw Error('new skin lost');
                if(locomotiveSpecs[id].acceleration!==undefined)throw Error('unverified acceleration');
            }
            return JSON.stringify(state);
        })()`);
        assert.equal(results,JSON.stringify([[false,false,false],[true,false,false],[true,false,false],[true,true,false],[true,true,false],[true,true,true]]));
    }
});

test('country display units and integer formatting are independent of language and retain distinct fictional country token labels',()=>{
    const {run}=game('pl-PL');
    for(const [country,code,symbol] of [['pl','◈ PL','◈ PL'],['gb','◈ GB','◈ GB'],['us','◈ US','◈ US']]){
        assert.equal(run(`countryCurrency['${country}']`),code);
        for(const language of ['pl','en']){
            const formatted=run(`formatGameCurrency(12345,'${country}','${language}')`);
            assert.equal(formatted.replace(/[^0-9]/g,''),'12345');assert.ok(formatted.includes(symbol));assert.doesNotMatch(formatted,/zł|GBP|USD|PLN|£|\$/);
            assert.equal(formatted.includes(language==='pl'?' ':','),true);
        }
    }
});
