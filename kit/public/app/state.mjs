// What the screen knows: the data from the server and the screen's own state, plus the rules read from them.
export const APP_VERSION='2.0.0';

// The seven steps. exit is the request that moves the character on from the step.
export const STEPS=[
 {id:'source',icon:'image',exit:'images'},
 {id:'images',icon:'grid',exit:'models'},
 {id:'candidates',icon:'cube',exit:'materials'},
 {id:'proportion',icon:'body',exit:'rig'},
 {id:'rig',icon:'bone',exit:'expressions'},
 {id:'expressions',icon:'face',exit:null},   // ⑥ 動作確認に進む (no agent) and 表情を作り直す (steps/late.mjs)
 {id:'review',icon:'play',exit:null}];
// Requests to the agent (the kinds of plan.md section 4): the step the agent takes the character to, and the icon of the work.
export const KINDS={images:{to:'images',icon:'grid'},'image-fix':{to:'images',icon:'pencil'},models:{to:'candidates',icon:'cube'},regenerate:{to:'candidates',icon:'refresh'},
 materials:{to:'proportion',icon:'brush'},rig:{to:'rig',icon:'bone'},expressions:{to:'expressions',icon:'face'},'expressions-redo':{to:'expressions',icon:'refresh'},free:{to:null,icon:'sparkle'}};
// Where a remake can start (the mock's choices: 画像〜表情).
export const REMAKE_STEPS=['images','candidates','proportion','rig','expressions'];
export const MODES=[['preview','play'],['edit','sparkle']];
export const stepOf=id=>STEPS.find(s=>s.id===id)||STEPS[0];
export const pos=id=>STEPS.findIndex(s=>s.id===id);

export const A={
 settings:null,chars:[],details:{},snapshots:{},
 screen:'home',open:null,pick:null,view:null,mode:'preview',
 menu:null,modal:null,onb:{agent:null,image:'tripo'},
 // Requests copied but not yet seen in the server's list, kept by the screen: {kind, text, stage:'copied'}.
 // dismissed: the failed request closed on this screen, by character (its id), until the server forgets it.
 pending:{},dismissed:{},
 // The remake dialog: from which step, and the same character or a copy.
 rm:{from:'images',how:'copy'},
 folds:{}
};

export const charOf=id=>A.chars.find(c=>c.id===id)||null;
export const openChar=()=>charOf(A.open);
export const pickChar=()=>charOf(A.pick)||A.chars[0]||null;
export const nameOf=c=>c?.name||'';
// The request in progress for a character: the server's job, or the one copied on this screen.
export function jobOf(c){
 if(!c)return null;
 const j=c.job;
 if(j?.stage==='failed'&&A.dismissed[c.id]===j.id)return null;
 return j||A.pending[c.id]||null;
}
export const running=c=>['lock','run'].includes(jobOf(c)?.stage);
export const failed=c=>jobOf(c)?.stage==='failed';
// One character works with the agent at a time: the other one holding a request, if any.
export const busyOther=c=>A.chars.find(x=>x.id!==c?.id&&jobOf(x)&&!failed(x))||null;
// Looking back at a finished step: read only.
export const lookingBack=()=>{const c=openChar();return !!c&&!c.finished&&!!A.view&&A.view!==c.step;};
export const locked=()=>A.screen==='char'&&running(openChar());
// While the agent works (run), the screen already shows the step it is taking the character to, like the mock;
// the server moves the step itself only when the request completes (app.step). A failure or a stop goes back.
export const shown=list=>list.map(c=>c.job?.stage==='run'&&c.job.to?{...c,step:c.job.to,finished:false}:c);
