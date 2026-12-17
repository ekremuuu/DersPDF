const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {transformFileSync}=require('@babel/core');
const {code}=transformFileSync(require.resolve('../mobile/support'),{plugins:['@babel/plugin-transform-modules-commonjs']});

function runSupport({os='ios',choice,openUrlError=false,shareAction='sharedAction'}){
  const calls=[];
  const rn={
    Platform:{OS:os},
    ActionSheetIOS:{showActionSheetWithOptions(_opts,cb){calls.push('sheet');cb(choice);}},
    Alert:{alert(title,_body,buttons){
      if(buttons){calls.push('alert-choice');buttons[choice].onPress();}
      else calls.push(['alert',title]);
    }},
    Linking:{async openURL(url){calls.push(['mailto',url]);if(openUrlError)throw Error('no mail');}},
    Share:{dismissedAction:'dismissedAction',async share(content,options){calls.push(['share',content,options]);return {action:shareAction};}},
  };
  const ctx={exports:{},require:id=>id==='react-native'?rn:undefined};
  vm.runInNewContext(code,ctx);
  return ctx.exports.composeSupport('Öneri','Selam').then(ok=>({ok,calls}));
}

test('iOS asks via action sheet and routes to mail, share sheet, or cancel',async()=>{
  const mail=await runSupport({os:'ios',choice:1});
  assert.equal(mail.ok,true);
  assert.equal(mail.calls[0],'sheet');
  assert.match(mail.calls[1][1],/^mailto:aliciekrem007@gmail\.com\?subject=DersPDF/);

  const shared=await runSupport({os:'ios',choice:2});
  assert.equal(shared.ok,true);
  assert.equal(shared.calls[1][0],'share');
  assert.match(shared.calls[1][1].message,/aliciekrem007@gmail\.com/);
  assert.match(shared.calls[1][1].message,/Selam/);

  const dismissed=await runSupport({os:'ios',choice:2,shareAction:'dismissedAction'});
  assert.equal(dismissed.ok,false);

  const canceled=await runSupport({os:'ios',choice:0});
  assert.equal(canceled.ok,false);
  assert.deepEqual(canceled.calls,['sheet']);
});

test('Android asks via dialog and handles missing mail app cleanly',async()=>{
  const failMail=await runSupport({os:'android',choice:0,openUrlError:true});
  assert.equal(failMail.ok,false);
  assert.equal(failMail.calls[0],'alert-choice');
  assert.equal(failMail.calls[2][0],'alert');

  const share=await runSupport({os:'android',choice:1});
  assert.equal(share.ok,true);
  assert.equal(share.calls[1][0],'share');
});
