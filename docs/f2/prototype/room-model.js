/* Anonymous, deterministic F2 fixtures only. No API, authentication or persistence. */
(function(root){
 'use strict';
 const tabs={overview:'総覧',menu:'メニュー',shopping:'買い物',tasks:'役割分担',schedule:'スケジュール',costs:'費用精算',members:'メンバー',management:'メンバー管理',settings:'イベント設定'};
 function facts(empty=false){return empty?{menu:[],shopping:[],tasks:[]}:{menu:[{name:'手づくり餃子',selected:true},{name:'季節のスープ',selected:true},{name:'炒飯',selected:false}],shopping:[{name:'野菜セット',store:'スーパーA',owner:null,bought:false},{name:'調味料',store:'スーパーA',owner:'参加者B',bought:false},{name:'米',store:'スーパーB',owner:'主催者',bought:true,actual:1200}],tasks:[{name:'餃子の下準備',owner:null,done:false},{name:'スープをつくる',owner:'参加者B',done:false},{name:'道具の準備',owner:'主催者',done:true}]};}
 function summary(f){return {selected:f.menu.filter(x=>x.selected).length,remaining:f.tasks.filter(x=>!x.done).length,bought:f.shopping.filter(x=>x.bought).length,totalShopping:f.shopping.length,done:f.tasks.filter(x=>x.done).length,totalTasks:f.tasks.length};}
 function reminders(f,host,ended=false){if(ended)return [];const a=[];if(host&&f.menu.some(x=>!x.selected))a.push({code:'menu',tab:'menu',title:'メニュー全体を確認しましょう',reason:'未確定の料理提案があります。'});if(!host&&f.tasks.some(x=>x.owner==='参加者B'&&!x.done))a.push({code:'mine',tab:'tasks',title:'自分の料理タスクを確認',reason:'担当中の未完了タスクがあります。'});if(f.shopping.some(x=>!x.owner&&!x.bought))a.push({code:'shopping',tab:'shopping',title:'未担当の買い物を相談',reason:'購入前で担当者がいない品目があります。'});if(host&&f.tasks.some(x=>!x.owner&&!x.done))a.push({code:'tasks',tab:'tasks',title:'料理の役割を相談',reason:'未担当の料理タスクがあります。'});if(!f.menu.length)a.push({code:'menu',tab:'menu',title:'最初の料理を提案しましょう',reason:'メニューはまだありません。'});return [...new Map(a.map(x=>[x.code,x])).values()];}
 root.MinnaRoomModel={tabs,facts,summary,reminders};
})(globalThis);
