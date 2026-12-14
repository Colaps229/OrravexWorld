'use strict';
// Оригінальні ілюстровані портрети оповідачів для майстра нового світу.
(function () {
  const PT = RW.Portraits = {}, U = RW.U, TAU = Math.PI * 2;
  function path(x, points, color, stroke) {
    x.beginPath(); x.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) x.lineTo(points[i][0], points[i][1]);
    x.closePath(); x.fillStyle = color; x.fill();
    if (stroke) { x.strokeStyle = stroke; x.lineWidth = 2; x.stroke(); }
  }
  function oval(x, cx, cy, rx, ry, color) {
    x.fillStyle = color; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, TAU); x.fill();
  }
  const styles = {
    orest: { bg: '#343a37', light: '#777967', skin: '#bb9278', shadow: '#815f50', hair: '#c5c4b4', coat: '#465355', trim: '#b29b6a', seed: 41 },
    lilea: { bg: '#343e32', light: '#77806a', skin: '#d2ae8d', shadow: '#99735f', hair: '#80523b', coat: '#5d704e', trim: '#c1af7a', seed: 57 },
    vykhor: { bg: '#3c3737', light: '#817668', skin: '#c7aa94', shadow: '#8c7066', hair: '#524341', coat: '#66534f', trim: '#b58d6c', seed: 83 }
  };
  function draw(x, id) {
    const s = styles[id] || styles.orest, r = U.rng(s.seed);
    // Полотно, плями й подряпини постійні для кожного персонажа.
    const bg = x.createLinearGradient(0, 0, 160, 210);
    bg.addColorStop(0, s.light); bg.addColorStop(.48, s.bg); bg.addColorStop(1, '#202522');
    x.fillStyle = bg; x.fillRect(0, 0, 160, 210);
    for (let i = 0; i < 340; i++) {
      x.fillStyle = i % 2 ? 'rgba(226,218,181,.055)' : 'rgba(10,15,13,.09)';
      x.fillRect(r() * 160, r() * 210, 1 + r() * 5, .5 + r() * 2);
    }
    oval(x, 80, 191, 68, 13, 'rgba(6,9,8,.38)');
    // Плечі, комір і шия: прості намальовані силуети, як у колоністів.
    path(x, [[12,210],[17,178],[36,164],[58,157],[102,157],[125,164],[143,179],[148,210]], '#202523', '#171b19');
    path(x, [[15,210],[20,181],[38,168],[58,160],[102,160],[123,168],[140,181],[145,210]], s.coat);
    path(x, [[43,169],[58,160],[80,181],[64,196]], '#303b36');
    path(x, [[117,169],[102,160],[80,181],[96,196]], '#303b36');
    path(x, [[67,139],[93,139],[96,165],[80,177],[64,165]], s.shadow, '#352c27');
    path(x, [[70,140],[90,140],[92,163],[80,171],[68,163]], s.skin);
    // Волосся за головою Лілеї та Вихора.
    if (id !== 'orest') {
      path(x, [[45,92],[45,62],[56,43],[80,37],[104,44],[115,64],[116,123],[126,157],[106,167],[95,145],[64,145],[52,167],[35,157],[44,123]], s.hair, '#282621');
    }
    oval(x, 47, 104, 7, 12, s.shadow); oval(x, 113, 104, 7, 12, s.shadow);
    path(x, [[48,76],[53,57],[67,47],[92,47],[107,57],[112,76],[110,117],[100,139],[88,149],[72,149],[59,139],[50,117]], '#302a26', '#252421');
    path(x, [[51,77],[56,59],[68,52],[92,52],[104,60],[109,78],[107,116],[98,135],[87,144],[73,144],[62,135],[53,116]], s.skin);
    path(x, [[51,84],[58,70],[62,124],[73,143],[62,135],[53,116]], 'rgba(81,55,43,.20)');
    path(x, [[105,77],[108,83],[106,115],[97,135],[87,143],[96,119]], 'rgba(255,225,185,.12)');
    // Лаконічні риси обличчя та промальовані тіні.
    x.strokeStyle = '#5c4338'; x.lineWidth = 2; x.beginPath(); x.moveTo(59,91); x.lineTo(72,89); x.moveTo(88,89); x.lineTo(101,91); x.stroke();
    oval(x, 66, 98, 2.6, 3.3, '#252825'); oval(x, 94, 98, 2.6, 3.3, '#252825');
    x.strokeStyle = s.shadow; x.lineWidth = 1.5; x.beginPath(); x.moveTo(80,100); x.lineTo(77,114); x.lineTo(82,116); x.moveTo(73,126); x.quadraticCurveTo(80,129,87,125); x.stroke();
    if (id === 'orest') {
      path(x, [[50,108],[59,117],[68,119],[80,116],[92,119],[101,116],[110,107],[106,131],[95,145],[80,150],[65,145],[54,131]], '#c5c4b4', '#5f615b');
      path(x, [[60,119],[69,116],[80,120],[91,116],[100,119],[91,123],[80,122],[69,123]], '#e0dfd1');
      x.strokeStyle = '#8e9189'; x.lineWidth = 1; for (let k=0;k<9;k++) { x.beginPath(); x.moveTo(62+k*4.5,126); x.lineTo(66+k*3.5,140); x.stroke(); }
      path(x, [[46,75],[49,56],[58,44],[102,44],[111,57],[114,75]], '#3d4b49', '#242e2d');
      path(x, [[44,72],[116,72],[113,81],[80,84],[47,81]], '#66706a', '#252d2a');
      path(x, [[76,54],[80,50],[84,54],[84,61],[80,65],[76,61]], s.trim, '#4c4637');
      x.strokeStyle = '#765f54'; x.beginPath(); x.moveTo(61,86); x.lineTo(72,108); x.stroke();
    } else if (id === 'lilea') {
      path(x, [[49,87],[50,64],[57,50],[69,43],[88,43],[104,51],[110,67],[110,86],[101,72],[87,62],[73,68],[60,80]], s.hair, '#3e3028');
      path(x, [[48,99],[52,116],[48,154],[39,163],[35,155],[39,129]], '#6b4230');
      path(x, [[112,99],[108,116],[112,154],[121,163],[125,155],[121,129]], '#6b4230');
      x.strokeStyle = '#a69666'; x.lineWidth = 2; x.beginPath(); x.moveTo(56,61); x.quadraticCurveTo(79,43,104,61); x.stroke();
      for (const [a,b] of [[61,58],[71,53],[82,51],[93,54],[101,59]]) { oval(x,a,b,3,3,'#c6bc92'); oval(x,a,b,1,1,'#817a50'); }
      path(x, [[101,173],[108,168],[113,174],[107,179]], s.trim, '#423e2f');
    } else {
      path(x, [[48,86],[48,67],[55,51],[67,44],[79,51],[91,42],[105,51],[113,68],[112,86],[98,68],[86,72],[71,64],[59,77]], s.hair, '#272524');
      path(x, [[52,82],[72,78],[81,85],[80,112],[68,118],[53,109]], '#c7c0a9', '#554b45');
      x.strokeStyle='#675950'; x.lineWidth=1.5; x.beginPath(); x.moveTo(55,92); x.lineTo(75,108); x.moveTo(74,91); x.lineTo(56,108); x.stroke();
      oval(x,66,97,3,3,'#292925');
      path(x, [[45,174],[58,165],[80,183],[102,165],[116,174],[98,190],[80,181],[62,190]], '#9b7962', '#453a32');
      x.strokeStyle='#704c44'; x.beginPath(); x.moveTo(73,126); x.quadraticCurveTo(84,133,92,123); x.stroke();
    }
    // Потертий край портрета.
    x.strokeStyle = '#aaa28a'; x.lineWidth = 2; x.strokeRect(2,2,156,206);
    x.strokeStyle = 'rgba(15,18,16,.7)'; x.lineWidth = 1; x.strokeRect(5,5,150,200);
  }
  PT.draw = function (cv, id) {
    const x = cv.getContext('2d'); x.clearRect(0,0,cv.width,cv.height);
    x.save(); x.scale(cv.width / 160, cv.height / 210); draw(x,id); x.restore();
  };
})();
