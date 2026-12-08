import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

function makeElement(id){
  const attrs=new Map();
  const el={
    id,value:'',textContent:'',innerHTML:'',hidden:false,open:false,style:{},dataset:{},
    classList:{toggle(){}},
    setAttribute(name,val){attrs.set(name,String(val))},
    getAttribute(name){return attrs.has(name)?attrs.get(name):null},
    removeAttribute(name){attrs.delete(name)},
    addEventListener(){},
    focus(){globalThis.document.activeElement=el},
    scrollIntoView(){},
    showModal(){el.open=true},
    close(){el.open=false;el.onclose?.()}
  };
  return el;
}

test('task edit rejects whitespace-only title with accessible inline feedback and preserves draft and task',async t=>{
  const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
  assert.match(html,/<input[^>]*id="edit-title"[^>]*aria-describedby="edit-title-error"/);
  assert.match(html,/<p[^>]*id="edit-title-error"[^>]*role="alert"/);

  const elements=new Map();
  for(const [,id] of html.matchAll(/\bid="([^"]+)"/g))elements.set(id,makeElement(id));
  for(const dynamicId of ['edit-current','start','complete','another','smaller','stuck-options','two-minute','rewrite','resume','clock']){
    elements.set(dynamicId,makeElement(dynamicId));
  }

  const initialTask={
    id:'task-1',
    title:'Original task title',
    step:'Open document',
    minutes:20,
    energy:1,
    priority:2,
    value:4,
    why:'Moves project forward',
    note:'Paused after outline',
    done:false
  };
  const storage=new Map([['adhd-flow-v1',JSON.stringify({tasks:[initialTask],minutes:15,energy:2,active:'task-1',timer:null,dump:''})]]);
  let saveCount=0;

  const prev={document:globalThis.document,localStorage:globalThis.localStorage,setInterval:globalThis.setInterval};
  t.after(()=>{
    globalThis.document=prev.document;
    globalThis.localStorage=prev.localStorage;
    globalThis.setInterval=prev.setInterval;
  });

  globalThis.setInterval=()=>0;
  globalThis.localStorage={
    getItem:k=>storage.has(k)?storage.get(k):null,
    setItem:(k,v)=>{saveCount++;storage.set(k,String(v))}
  };
  globalThis.document={
    activeElement:null,
    getElementById:id=>elements.get(id)||null,
    querySelectorAll:()=>[],
    querySelector:()=>makeElement('q'),
    addEventListener(){},
    dispatchEvent(){}
  };

  await import('../dist/app.mjs?edit-test='+Date.now());

  const $=id=>elements.get(id);
  const savedTask=()=>JSON.parse(storage.get('adhd-flow-v1')).tasks[0];
  const openEditor=()=>$('tasks').onclick({target:{closest:()=>({dataset:{action:'edit',id:'task-1'}})}});
  const submitEditor=()=>{let prevented=false;$('edit-form').onsubmit({preventDefault(){prevented=true}});return prevented};

  // Open editor and verify initial fields and clean error state.
  openEditor();
  assert.equal($('editor').open,true);
  assert.equal($('edit-title').value,'Original task title');
  assert.equal($('edit-title-error').textContent,'');
  assert.equal($('edit-title').getAttribute('aria-invalid'),null);

  // Edit title to spaces-only while editing other fields in the draft.
  const savesBefore=saveCount;
  $('edit-title').value='   \t  ';
  $('edit-step').value='Draft one paragraph';
  $('edit-minutes').value='30';
  $('edit-why').value='Important milestone';

  assert.equal(submitEditor(),true);

  // Must not save, must keep original task intact, must keep dialog open and draft intact, and must show feedback.
  assert.equal(saveCount,savesBefore);
  assert.deepEqual(savedTask(),initialTask);
  assert.equal($('editor').open,true);
  assert.equal($('edit-step').value,'Draft one paragraph');
  assert.equal($('edit-minutes').value,'30');
  assert.equal($('edit-why').value,'Important milestone');
  assert.match($('edit-title-error').textContent,/title/i);
  assert.equal($('edit-title').getAttribute('aria-invalid'),'true');
  assert.equal(globalThis.document.activeElement,$('edit-title'));

  // Typing more spaces keeps the validation error visible.
  $('edit-title').value='    ';
  $('edit-title').oninput();
  assert.match($('edit-title-error').textContent,/title/i);
  assert.equal($('edit-title').getAttribute('aria-invalid'),'true');

  // Entering a valid title clears the error and permits saving with the preserved draft.
  $('edit-title').value='  Updated task title  ';
  $('edit-title').oninput();
  assert.equal($('edit-title-error').textContent,'');
  assert.equal($('edit-title').getAttribute('aria-invalid'),null);

  assert.equal(submitEditor(),true);
  assert.equal($('editor').open,false);
  assert.ok(saveCount>savesBefore);
  assert.deepEqual(savedTask(),{
    ...initialTask,
    title:'Updated task title',
    step:'Draft one paragraph',
    minutes:30,
    why:'Important milestone'
  });

  // Triggering the error again and cancelling clears feedback and keeps the saved task unchanged.
  const afterValidSave=savedTask();
  const savesBeforeCancel=saveCount;
  openEditor();
  $('edit-title').value='   ';
  $('edit-step').value='Unsaved draft step';
  submitEditor();
  assert.match($('edit-title-error').textContent,/title/i);

  $('close-editor').onclick();
  assert.equal($('editor').open,false);
  assert.equal($('edit-title-error').textContent,'');
  assert.equal($('edit-title').getAttribute('aria-invalid'),null);
  assert.equal(saveCount,savesBeforeCancel);
  assert.deepEqual(savedTask(),afterValidSave);
});
