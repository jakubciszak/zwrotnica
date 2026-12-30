'use strict';
// Regression fixtures model a player who has acknowledged every current
// onboarding card. Fresh-player first exposure is covered independently.
const known=['switch','bonus','loop','multi','three','mountain','bridge','key-loop','dispatch','crossing','station','cargo','cargo-branch','workshop','speed','signals'];
module.exports={experiencedMechanics:page=>page.addInitScript(ids=>{if(!localStorage.getItem('zwrotnica:mechanics:seen:v1'))localStorage.setItem('zwrotnica:mechanics:seen:v1',JSON.stringify(ids));},known)};
