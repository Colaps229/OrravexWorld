'use strict';
// Articulated colonists. Feet at +9, crown near -15, facing right in local space.
(function () {
  const { GFX, D, U } = RW;
  const ink = '#302329', brass = '#e6b263', steel = '#9eb5c4', leather = '#79472c';
  const { sin, cos, PI } = Math;
  function paint(c, fill, stroke) {
    c.fillStyle = fill; c.fill();
    if (stroke) { c.lineWidth = stroke; c.strokeStyle = ink; c.stroke(); }
  }
  function oval(c,x,y,w,h,color,edge=0) {
    c.beginPath(); c.ellipse(x,y,w,h,0,0,2*PI); paint(c,color,edge);
  }
  function box(c,x,y,w,h,r,color,edge=0) {
    c.beginPath(); c.roundRect(x,y,w,h,r); paint(c,color,edge);
  }
  function line(c,x,y,a,b,color,width) {
    c.beginPath(); c.moveTo(x,y); c.lineTo(a,b); c.strokeStyle=color; c.lineWidth=width; c.stroke();
  }
  function poly(c,color,...xy) {
    c.beginPath(); c.moveTo(xy[0],xy[1]);
    for(let i=2;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1]);
    c.closePath(); paint(c,color,.35);
  }
  function satin(c,color,x,y,r) {
    const g=c.createRadialGradient(x-r*.36,y-r*.52,.2,x,y,r);
    g.addColorStop(0,U.shade(color,.22)); g.addColorStop(.63,color); g.addColorStop(1,U.shade(color,-.26));
    return g;
  }

  // Heads are immutable between blinks. Keep the cache local to a pawn's appearance.
  const heads = new WeakMap();
  function head(look,view,closed) {
    const key = [look.skin,look.hair,look.hairStyle,view,closed].join(':');
    let cache=heads.get(look);
    if (!cache) heads.set(look,cache=new Map());
    if (cache.has(key)) return cache.get(key);
    const img=GFX.mk(120,128,c=>{
      c.scale(8,8); c.translate(7.5,9.4); c.lineCap=c.lineJoin='round';
      const side=view===1, back=view===2, style=look.hairStyle;
      const skin=look.skin,hair=look.hair,gloss=satin(c,hair,0,-1,5);
      if(style===5||style===4){
        const bun=style===5, x=side?-3.7:0, y=bun?(side?-4.1:-5.08):-1.8;
        oval(c,x,y,2.22,bun?2:1.6,satin(c,hair,x,y,2.2),.47);
        if(bun)line(c,x-1.12,y-.84,x-.26,y-1.3,'#ffffff55',.34);
      }
      oval(c,0,-.05,4.29,4.68,satin(c,skin,0,0,5),.48);
      if (!side) for(const d of [-1,1])oval(c,d*4.09,.69,.7,1.04,skin,.33);
      if(style){
        c.beginPath(); c.moveTo(-4.2,1.1);
        c.bezierCurveTo(-6,-7.4,5.4,-7.1,4.42,-1.24);
        if(back)c.bezierCurveTo(4,5,-2.8,5.2,-4.2,1.1);
        else if(side){c.quadraticCurveTo(3,-1.5,1.52,-2.4); c.quadraticCurveTo(.3,-2,-.9,1.7); c.lineTo(-3.3,2.8);}
        else if(style===5){c.quadraticCurveTo(3,-1.3,2.5,-2.5);c.quadraticCurveTo(0,-1,-2.8,-2.46);c.lineTo(-4.2,1.1);}
        else {c.lineTo(2.52,-2.55);c.quadraticCurveTo(-.2,-1.1,-4.2,-.76);}
        c.closePath();paint(c,gloss,.44);
        c.save();c.clip();
        for(let i=0;i<6;i++){
          c.beginPath();c.moveTo(i*.87-1,-5.1);c.quadraticCurveTo(i*.89-2,-3,i-4,-1.45);
          c.strokeStyle=i%2?'#ffeaca42':'#19101e33';c.lineWidth=.25;c.stroke();
        }
        c.restore();
        if(style===3)poly(c,hair,-3,-3.9,-2.6,-6,-1.5,-5.4,-.3,-7,1,-5.45,2.5,-6.3,3.1,-3.8);
        if(style===2&&!back)oval(c,-3.96,-.12,.68,2.9,gloss,.24);
      }
      if(back)return;
      if(side)oval(c,-1.54,.91,.85,1.1,skin,.29);
      for(const ex of side?[2.7]:[-1.54,1.54]){
        oval(c,ex,1.65,.98,.47,'#d968583b');
        c.beginPath();c.moveTo(ex-.77,-.72);c.quadraticCurveTo(ex,-1.19,ex+.78,-.76);
        c.strokeStyle=ink;c.lineWidth=.26;c.stroke();
        if(closed)line(c,ex-.58,.65,ex+.6,.65,ink,.27);
        else{
          oval(c,ex,.57,.53,.76,'#211820');
          oval(c,ex-.15,.24,.135,.165,'#fff5df');
          line(c,ex-.64,.08,ex+.33,.05,ink,.17);
        }
      }
      const lip=side?2.33:0;
      c.beginPath();c.moveTo(lip-.65,2.64);c.quadraticCurveTo(lip,2.98,lip+.65,2.64);
      c.strokeStyle=U.mix(skin,'#502023',.76);c.lineWidth=.23;c.stroke();
    });
    cache.set(key,img);return img;
  }

  function outfit(c,ap,color,w,back,side) {
    c.save();c.scale(w/3.4,1);
    const dark=U.shade(color,-.38),light=U.shade(color,.28);
    if(ap==='duster'){
      poly(c,'#815632',-3.1,-1,-4.35,6.6,-.6,6,.1,3.9,.7,6.4,4.1,6,3,-1);
    }
    box(c,-3.45,-4.72,6.9,8.38,1.55,satin(c,color,0,-1.3,5.1),.49);
    if(ap==='flak_vest'){
      box(c,-3.45,-4.21,6.9,6.89,.8,'#384438',.48);
      for(const d of [-1,1]){
        box(c,1.98*d-.62,-4.98,1.24,2.55,.35,'#859059',.3);
        box(c,1.61*d-1.21,-.5,2.42,2.72,.43,'#68754d',.32);
        line(c,d*1.61-.87,.27,d*1.61+.87,.27,'#abb085',.32);
      }
      box(c,-2.61,-3.46,5.22,2.54,.38,'#606e4d',.23);
      line(c,-2,-2.27,2,-2.27,'#a5ad7a',.44);
    }else if(ap==='plate_armor'){
      for(let i=0;i<4;i++){
        const y=1.32-i*1.43;
        poly(c,satin(c,steel,-1,y,4.3),-3.15,y,3.15,y,3,y+1.32,0,y+2,-3,y+1.32);
        line(c,-2.76,y+.92,-.5,y+1.48,'#e8f5ff',.31);
      }
      line(c,0,-3,0,.52,'#edf7ff',.35);
    }else if(ap==='tribal_wear'){
      poly(c,'#a16c42',-3,-3.9,3.3,-1.8,3.95,4,2,3.55,.96,4.45,-.8,3.87,-3.9,4.5);
      for(let i=-2;i<=2;i++)line(c,i*1.22,-2+i*.36,i*1.22-.3,-1+i*.36,'#f5dca3',.57);
    }else if(ap==='parka'){
      box(c,-3.54,1,7.08,3.55,.86,color,.42);
      line(c,-3.2,4,3.2,4,'#f8e5c6',1.04);
      if(!back)line(c,0,-3.7,0,3.59,'#e1c58e',.47);
      line(c,-3.1,-3.9,3.1,-3.9,'#fff2d3',1.66);
    }else if(!back){
      poly(c,'#e4c1a0',-1.4,-4.63,1.4,-4.63,0,-3.1);
      if(ap){
        for(const d of [-1,1])poly(c,light,0,-.78,2.53*d,-3.94,1.22*d,-4.43);
        line(c,0,-.92,0,2.91,'#402b24',.38);
      }else{
        line(c,-1.44,-4.35,0,-2.94,light,.41);line(c,0,-2.94,1.44,-4.35,light,.41);
        if(!side)box(c,1.04,-1.79,1.62,1.43,.28,color,.24);
      }
      for(let i=0;i<3;i++)oval(c,0,-1.98+i*1.1,.18,.18,ap?brass:dark);
    }
    if(ap!=='parka'){
      box(c,-3.35,1.87,6.7,1.05,.33,'#60402b',.31);
      if(!back)box(c,side?1.54:-.7,1.79,1.4,1.14,.21,brass,.29);
      if(ap)box(c,-3.7,1.41,1.55,1.99,.28,leather,.29);
    }
    c.restore();
  }

  const tools={mine:'pick',build:'hammer',decon:'hammer',chop:'axe',harvest:'sickle',sow:'hoe',butcher:'cleaver',fish:'rod',clean:'brush',research:'pen',tend:'bandage'};
  function working(j) {
    if(!j)return;
    if(j.type==='lesson'&&j.t>0)return 'pen';
    if(j.type==='veterinary'&&j.stage===2)return 'bandage';
    if(j.type==='clean')return j.t>0?'brush':null;
    if(j.type==='bill'&&j.stage===4) {
      const skill=D.recipes[j.bill?.recipe]?.skill;
      return skill==='mining'?'pick':skill==='cooking'?'spoon':'hammer';
    }
    if(j.stage===(j.type==='build'?4:j.type==='tend'?3:1))return tools[j.type];
  }
  function tool(c,id) {
    const metal='#c2d1d7';
    if(id==='bandage'){box(c,-1,-1.2,3.9,2.4,.5,'#fff5e4',.33);line(c,1,-.72,1,.72,'#bd4233',.49);line(c,.28,0,1.72,0,'#bd4233',.49);return;}
    if(id==='pen'){line(c,-1.8,0,2.8,0,'#64401e',.71);oval(c,2.8,0,.4,.4,ink);return;}
    box(c,-2.15,-.5,id==='rod'?18:11,1,.41,'#996035',.38);
    line(c,-1.8,-.22,8,-.22,'#efb977',.19);
    if(id==='pick'){
      poly(c,steel,6.84,-3.25,8.69,-1.49,9,.75,8.07,3.2,6.48,4.34,7.42,1,7.46,-1.24);
      line(c,8.45,-.97,8.41,1.18,'#fff',.32);
    }else if(id==='axe'||id==='cleaver'){
      poly(c,steel,7,-1.58,8.81,-1.58,9.81,2.95,7.55,3.29,5.94,2.8,7,.3);
      line(c,6.42,2.61,9.39,2.86,'#e7f9ff',.57);
    }else if(id==='hammer'){
      box(c,6.64,-2.02,2.67,4.33,.38,'#546474',.44);
      box(c,6.43,1.51,3.1,1,.25,metal,.24);
      line(c,7,-1.51,7,.89,metal,.41);
    }else if(id==='sickle'){
      c.beginPath();c.arc(6,2,2.52,-PI/2,1.22);c.strokeStyle=metal;c.lineWidth=1.1;c.stroke();
    }else if(id==='rod'){
      line(c,15.6,0,9,13,'#dce4df',.23);oval(c,9,13,.53,.86,'#ed6854');
    }else if(id==='spoon')oval(c,8.3,0,1.64,1.12,'#d1aa71',.31);
    else if(id==='brush')box(c,7.15,-1.9,2.54,3.8,.42,'#ceaa63',.45);
    else poly(c,metal,7,-.7,8.6,-.7,9.2,2.78,6.81,2.78);
  }

  function weapon(c,id,mod,draw,flash) {
    if(id==='bow'){
      c.beginPath();c.moveTo(1,-7);c.quadraticCurveTo(8,0,1,7);c.strokeStyle='#734322';c.lineWidth=1.24;c.stroke();
      line(c,1,-7,-draw,0,'#f2e2c9',.29);line(c,-draw,0,1,7,'#f2e2c9',.29);
      line(c,-draw,0,10-draw,0,ink,.47);poly(c,steel,11-draw,0,8-draw,-.8,8-draw,.8);
    }else if(id==='spear'||id==='club'||id==='mace'){
      box(c,-4,-.6,id==='spear'?15:11,1.23,.52,leather,.33);
      if(id==='spear')poly(c,steel,10,-1.34,14,0,10,1.34);
      else oval(c,7,0,2.29,1.89,id==='club'?leather:steel,.39);
    }else if(id==='knife'||id==='stone'||id==='sword'){
      const len=id==='sword'?11:5.7;
      box(c,-2,-.57,3.3,1.14,.31,leather,.29);
      poly(c,id==='stone'?'#999588':steel,1,-.86,len-1.9,-.86,len,0,len-1.9,.86,1,.86);
      line(c,1.4,-.54,len-1.8,-.54,'#f8fcff',.27);line(c,1,-1.68,1,1.68,brass,.74);
    }else{
      const handgun=id==='revolver',length=handgun?6:id==='sniper'?14:11;
      const barrel=length+(mod==='silenced'?2.6:0);
      if(!handgun){
        poly(c,id==='shotgun'?leather:'#424c50',-5,-1,-.6,-1,-.6,.7,-5,1.68);
        if(id==='rifle')box(c,1.4,.04,1.97,2.86,.39,'#333942',.37);
        box(c,3.3,-.31,4,1.48,.38,id==='shotgun'?leather:'#576769',.36);
      }
      box(c,-.68,-.53,1.42,2.89,.39,leather,.31);
      box(c,0,-1.03,length,1,.25,'#3c4651',.32);
      box(c,-.92,-1.39,handgun?3.9:5.92,1.98,.34,'#596373',.42);
      line(c,-.51,-1.06,handgun?2.6:4.55,-1.06,'#afbfca',.24);
      if(mod==='scope'||id==='sniper'){
        box(c,.18,-2.89,4.2,1.22,.32,'#253141',.26);line(c,4.23,-2.83,4.23,-1.87,'#59bfce',.45);
      }
      if(mod==='silenced')box(c,length-.8,-1.32,3.4,1.66,.26,'#252c32',.27);
      if(mod==='powered'||mod==='piercing'||mod==='reinforced')
        box(c,.73,-.9,1.85,1.05,.22,mod==='powered'?'#74e7ff':mod==='piercing'?brass:steel,.22);
      if(flash&&mod!=='silenced')poly(c,'#ffce54',barrel,-.6,barrel+1,-1.9,barrel+4,-.5,barrel+1,.96);
    }
  }

  // Both hand positions are measured in the same coordinate system as the held object.
  function grip(p,job,tick,aim,mirror) {
    const side=p.face===1||p.face===3, wave=sin(tick*.25);
    if(p.carrying)return {x:1,y:1,a:0,l:-4,r:4,person:p.carrying};
    const use=!p.moving&&working(job);
    if(p.carry&&use!=='bandage'){
      const eating=job?.type==='eat'&&job.stage===2;
      const bite=eating?(1+sin((job.t||0)*.18))*.5:0;
      const span=eating?2.48:4.28;
      return {x:side?4.58:0,y:1.28-bite*4.6,a:0,l:side?span*.6:-span,r:side?-span*.52:span,item:p.carry,eating};
    }
    if(use){
      const cycle=(job.stroke||0)/32;
      const lift=cycle<.62?cycle/.62:cycle<.81?1-(cycle-.62)/.19:0;
      const up=lift*lift*(3-2*lift);
      let a=.31-up*1.65, x=5.1+up*.35,y=.4-up*3.67;
      if(use==='axe')a-=.26*(1-up);
      if(!side){
        const back=p.face===2;
        x=3.75+up*1.7;
        a=back?-.98-up*.38:1.06-up*2.09;
        y=back?-3.6-up*2.04:.44-up*3.2;
      }
      if(use==='hoe'||use==='sickle'||use==='brush'||use==='spoon'){
        a=.42+wave*.23; x=3+wave; y=.28+wave*.55;
      }
      if(use==='rod'){a=-.71+sin(tick*.068)*.12;y=-.82; x=4.1;}
      if(use==='pen'||use==='bandage'){a=.8+wave*.25;x=4.1+wave;y=.16;}
      return {x,y,a,l:0,r:use==='pen'||use==='bandage'?-1.5:2.25,use};
    }
    const id=p.equip?.weapon;
    if(!id||!D.items[id]?.w)return null;
    const [base,mod]=id.split('_'), ranged=D.items[id].w.kind==='ranged';
    const since=tick-(p.attackTick??-100);
    const kick=since>=0?Math.max(0,1-since/(ranged?6:14)):0;
    const active=aim!=null||kick>0;
    const direction=aim??(kick?p.attackAngle:0)??0;
    const angle=active?Math.atan2(sin(direction),mirror*cos(direction)):(ranged ? 0.36:-.74);
    const a=angle-(ranged ? 0.15*kick:.73*(active?1-kick:0));
    const reach=active?(ranged?3.42-kick*1.33:3+kick*3):2.42;
    const draw=base==='bow'?Math.min(3.3,(p.aim||0)*.08):0;
    const oneHand=!ranged&&base!=='spear';
    const offset=!side&&active?2.7:oneHand?2:0;
    return {x:reach*cos(a)+offset,y:(active?-1.92:.52)+reach*sin(a),a,l:oneHand?null:-draw,r:base==='revolver' ? 0.85:base==='bow'?4.43:ranged?5.12:base==='spear'?3.25:0,
      base,mod,draw,flash:kick>.64};
  }


  function limb(c,x,y,kx,ky,tx,ty,width,color) {
    c.beginPath();c.moveTo(x,y);c.lineTo(kx,ky);c.lineTo(tx,ty);
    c.strokeStyle=ink;c.lineWidth=width+.8;c.stroke();
    c.strokeStyle=color;c.lineWidth=width;c.stroke();
  }
  function prosthesis(c,id,x,y,tx,ty) {
    const bionic=D.items[id]?.prost?.bionic;
    line(c,x,y,tx,ty,ink,2.43);
    line(c,x,y,tx,ty,bionic?steel:leather,1.77);
    line(c,x,y,tx,ty,bionic?'#62ecff':'#bb895a',.38);
    oval(c,x,y,1.18,1.18,bionic?'#617886':brass,.3);
  }
  function leg(c,d,side,stride,lift,bob,pants,prost) {
    const x=side?d*.62:d*1.76;
    const fx=x+(side?stride:d*.19),fy=7.84-lift-bob;
    const knee=x+(side?stride*.53+lift*.58:0);
    limb(c,x,2.81,knee,5.23-lift*.55,fx,fy,2.51,pants);
    line(c,knee-.72,5.23-lift*.55,knee+.54,5.1-lift*.55,'#ffffff24',.32);
    if(prost)prosthesis(c,prost,knee,5.23-lift*.55,fx,fy);
    box(c,fx-1.37,fy-1.12,side?3.86:2.91,2.23,.79,satin(c,leather,fx,fy,2),.4);
    line(c,fx-1.06,fy+.91,fx+(side?2.04:1.22),fy+.91,ink,.39);
    line(c,fx-.62,fy-.42,fx+.61,fy-.42,'#d0a473',.23);
  }
  function arm(c,d,side,w,hand,color,skin,ap,prost) {
    const x=side?-.54*d:w*d, y=-3.23;
    const [hx,hy]=hand;
    const kx=(x+hx)*.5+(side?-1.05:d*.78),ky=(y+hy)*.5+Math.min(1.98,Math.max(0,(5-hy)*.34));
    const long=ap&&ap!=='tribal_wear'&&ap!=='flak_vest';
    limb(c,x,y,kx,ky,hx,hy,1.73,long?color:skin);
    if(ap!=='tribal_wear'||d<0){
      const ex=x+(kx-x)*.84,ey=y+(ky-y)*.78;
      line(c,x,y,ex,ey,ink,2.93);line(c,x,y,ex,ey,color,2.23);
      line(c,ex-.84,ey,ex+.84,ey,U.shade(color,.32),.57);
    }
    if(ap==='plate_armor')box(c,x-1.73,y-.96,3.57,2.36,.78,satin(c,steel,x,y,2),.39);
    if(prost)prosthesis(c,prost,kx,ky,hx,hy);
  }
  function held(c,h) {
    c.save(); c.translate(h.x,h.y); c.rotate(h.a);
    if(h.use)tool(c,h.use);
    else if(h.person){
      c.rotate(PI/2);GFX.drawPawn(c,h.person,0,0,.78,{passenger:true,hideWeapon:true});
    }else if(h.item){
      const size=h.eating?7.3:11;
      const loads=h.item.loads;
      if(loads?.some(l=>l.def!==h.item.def)){
        const other=loads.find(l=>l.def!==h.item.def);
        c.drawImage(GFX.itemIcon(other.def),-1,-7,7,7);
        c.drawImage(GFX.itemIcon(h.item.def),-6,-7,8,8);
        box(c,-5,-1.75,10,3.54,.58,leather,.39);
        for(const x of [-3.49,3.49])line(c,x,-1.57,x,1.57,brass,.64);
      }else c.drawImage(GFX.itemIcon(h.item.def),-size/2,-size*.61,size,size);
    }else weapon(c,h.base,h.mod,h.draw,h.flash);
    c.restore();
  }

  GFX.drawPawn = function (c,p,px,py,s,o={}) {
    const look=p.look, tick=RW.G?.tick||0;
    const lying=p.downed||p.inBed||p.sleeping||p.dead||o.passenger;
    const moving=p.moving&&!lying, job=p.job;
    const running=moving&&(p.drafted||p.isEnemy||job?.type==='flee'||job?.type==='fire'||p._hailDest!=null||p._toxicDest!=null);
    const face=lying?0:p.face||0,side=face===1||face===3,back=face===2;
    const mirror=face===3?-1:1, ap=p.equip?.apparel;
    const color=D.items[ap]?.color||look.shirt;
    const w=(side?2.42:3.36)*(look.body==='thin' ? 0.89:look.body==='broad'?1.13:1);
    const phase=(p.phase||0)*(running?1.14:1);
    const swing=moving?sin(phase):0;
    const pose=lying||o.hideWeapon?null:grip(p,job,tick,o.aimAngle,mirror);
    const bend=pose?.use&&['sickle','hoe','brush'].includes(pose.use);
    const bob=moving?-Math.abs(swing)*(running?1.18:.63):bend?1.2+.56*sin(tick*.25):p.dead||o.hideWeapon?0:.14*sin(tick*.077+(p.id||0));
    c.save();c.translate(px,py);c.scale(s*mirror,s);c.lineJoin=c.lineCap='round';
    if(!o.passenger&&!p.inBed){
      c.save();c.translate(0,lying?2:8.69);c.scale(lying?12:7.55,lying?5.67:2.76);
      const shadow=c.createRadialGradient(0,0,.03,0,0,1);
      shadow.addColorStop(0,'#100c18a3');shadow.addColorStop(1,'#100c1800');
      c.fillStyle=shadow;c.fillRect(-1,-1,2,2);c.restore();
    }
    if(lying&&!o.passenger){
      const bed=p.bedDef&&(p.sleeping||p.inBed);
      c.rotate(bed?(p.bedRot||0):(p.id%2?1:-1)*PI/2);
      c.translate(0,bed?1:2);
    }
    c.translate(0,bob);
    for(const d of [-1,1]){
      const lift=moving?Math.max(0,cos(phase)*d)*(running?2.45:1.42):0;
      leg(c,d,side,swing*d*(running?3.72:2.43),lift,bob,d<0&&side?U.shade(look.pants,-.23):look.pants,p.prost?.[d<0?'lleg':'rleg']);
    }
    const tilt=o.aimAngle!=null?0:side?(running ? 0.22:bend ? 0.32:pose?.use ? 0.12:0):swing*.046;
    c.translate(0,2);c.rotate(tilt);c.translate(0,-2);
    const hands=[-1,1].map(d=>{
      const pos=d===-1?pose?.l:pose?.r;
      if(pos!=null)return [pose.x+pos*cos(pose.a),pose.y+pos*sin(pose.a)];
      if(side)return [-swing*d*(running?3.98:2.83)+(running?1.16:0),running?-.24+swing*d:2.15-Math.abs(swing)];
      return [d*(w+1.22),2.03-swing*d*1.65-(running?1.47:0)];
    });
    function drawArm(i){
      arm(c,2*i-1,side,w,hands[i],color,look.skin,ap,p.prost?.[i?'rarm':'larm']);
    }
    function palm(i) {
      const [x,y]=hands[i];
      oval(c,x,y,1.03,1.14,look.skin,.36);
      if(pose)oval(c,x+.37,y-.54,.51,.41,U.shade(look.skin,.12),.17);
    }
    if(side||back){drawArm(0);if(back||!pose||pose.item||pose.l==null)palm(0);}
    if(back){drawArm(1);palm(1);if(pose)held(c,pose);}
    if(look.hairStyle===2||look.hairStyle===4){
      const tail=look.hairStyle===4;
      oval(c,side?-3.22:0,-5.45+bob*.55,tail?1.68:4.56,4.65,look.hair,.37);
    }
    outfit(c,ap,color,w,back,side);
    if(!back){
      if(!side)drawArm(0);
      drawArm(1);
    }
    const closed=!!(p.dead||p.sleeping||p.downed||(!o.hideWeapon&&(tick+(p.id||0)*17)%232<6));
    const turn=side ? 0.61:0;
    c.drawImage(head(look,side?1:face,closed),turn-7.5,-17.73,15,16);
    if(back&&(look.hairStyle===2||look.hairStyle===4))oval(c,0,-4.68,look.hairStyle===2?4.13:1.62,3.95,look.hair,.33);
    if(!back){
      if(pose)held(c,pose);
      if(!side||(pose&&!pose.item&&pose.l!=null))palm(0);
      palm(1);
    }
    c.restore();
  };
})();
