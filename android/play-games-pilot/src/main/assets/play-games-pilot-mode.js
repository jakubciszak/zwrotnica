'use strict';
// This file is packaged only in the isolated Play Games pilot. A family-only
// mode avoids an age questionnaire by disabling ALL custom adult account APIs.
Object.defineProperty(window,'SwitchyardPlayGamesPilot',{value:true});
const pgsCard=document.createElement('button');
pgsCard.type='button';pgsCard.id='homePgsBackup';
pgsCard.className='home-card home-google';
pgsCard.innerHTML='<span class="home-symbol" aria-hidden="true">☁</span><span><strong id="pgsBackupTitle">Zaloguj się do Play Games</strong><small id="pgsBackupHint">Opcjonalna kopia kampanii</small></span><span class="home-arrow" aria-hidden="true">›</span>';
document.getElementById('homeGoogle').after(pgsCard);
