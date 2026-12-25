'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
test('female portrait silhouette is distinct, customization stays unrestricted, legacy profile is preserved',()=>{
    const pixels=[];
    const context=vm.createContext({
        countryList:[{id:'pl'},{id:'gb'},{id:'us'}],gameCountry:'pl',
        campaignTotals:()=>({completed:24}),campaignProgress:{},campaignsForCountry:()=>['city','mountain','port'].map(id=>({id,tiers:Array(8)})),
        campaignStorageKey:()=>'',localStorage:{getItem:()=>null},tr:s=>s,
        document:{createElement:()=>({getContext:()=>({set fillStyle(value){this.color=value},fillRect(...coords){pixels.push([this.color,...coords])}})})}
    });
    for(const file of ['driver.js','driver-art.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),context);
    const get=code=>JSON.parse(JSON.stringify(vm.runInContext(code,context)));
    const legacy={version:1,name:'Kasia',face:'oval',skin:'deep',hair:'long',uniform:'pl-steam'};
    context.legacy=legacy;
    const migrated=get('normalizeDriver(legacy)');
    for(const key of Object.keys(legacy))assert.equal(migrated[key],legacy[key]);
    assert.equal(migrated.title,'neutral');
    assert.equal(migrated.accessory,'none');
    assert.equal(migrated.hairColor,'plum');
    assert.equal(migrated.facialHair,'none');
    assert.equal(get("normalizeDriver({hair:'swept',accessory:'beard'}).facialHair"),'beard');
    assert.equal(get("normalizeDriver({hair:'swept',accessory:'beard'}).hairColor"),'chestnut');
    assert.equal(get("normalizeDriver({hair:'swept',accessory:'beard'}).accessory"),'none');
    assert.deepEqual(get("normalizeDriver(normalizeDriver({hair:'curly',hairColor:'ginger',facialHair:'moustache',accessory:'glasses'}))"),get("normalizeDriver({hair:'curly',hairColor:'ginger',facialHair:'moustache',accessory:'glasses'})"));
    assert.equal(get("driverName(normalizeDriver({title:'female'}))"),'Maszynistka');
    assert.equal(get("driverName(normalizeDriver({title:'male'}))"),'Maszynista');
    assert.equal(get('driverName(normalizeDriver({}))'),'Twój profil');
    assert.equal(get("normalizeTouristProfile({uniform:'pl-steam'}).uniform"),'tourist-casual');
    assert.equal(get("normalizeDriver({uniform:'tourist-casual'}).uniform"),'classic');
    assert.equal(get("normalizeTouristProfile({uniform:'tourist-hoodie',hair:'long',facialHair:'beard',accessory:'glasses'}).uniform"),'tourist-hoodie');
    assert.equal(get('touristOutfits.length'),5);
    for(const uniform of ['classic','pl-steam','pl-diesel','pl-modern','gb-steam','gb-diesel','gb-modern','us-steam','us-diesel','us-modern','tourist-casual','tourist-hiker','tourist-hoodie','tourist-summer','tourist-city']){
        const render=(title,hair,accessory,hairColor,facialHair)=>{
            pixels.length=0;
            vm.runInContext('driverAvatarSprite('+JSON.stringify({title,hair,accessory,uniform,hairColor,facialHair})+')',context);
            return JSON.stringify(pixels);
        };
        const unique=new Set();
        for(const hair of ['short','swept','curly','long','bald','bob','braids','ponytail']){
            const portrait=render('female',hair,'glasses');
            assert.notEqual(portrait,render('male',hair,'glasses'));
            assert.notEqual(portrait,render('neutral',hair,'glasses'));
            assert.equal(render('male',hair,'glasses'),render('neutral',hair,'glasses'));
            unique.add(portrait);
        }
        assert.equal(unique.size,8);
        for(const title of ['female','male','neutral']){
            const variants=new Set(['none','glasses','freckles','beard'].map(a=>render(title,'braids',a)));
            assert.equal(variants.size,4);
            for(const hair of ['braids','short']){
                assert.equal(new Set(['none','stubble','moustache','beard'].map(f=>render(title,hair,'glasses','ginger',f))).size,4);
                assert.equal(new Set(['brown','chestnut','black','plum','blond','ginger','grey','white'].map(color=>render(title,hair,'glasses',color,'beard'))).size,8);
            }
            assert.equal(render(title,'curly','beard'),render(title,'curly','none','black','beard'));
        }
    }
});
