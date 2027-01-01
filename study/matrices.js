'use strict';
// SS-64. Rows of U are concepts, columns are queries. S goes from row to column.
const assert=require('node:assert/strict');
const valid=x=>Number.isFinite(x)&&x>=0&&x<=1;
function matrix(a) {
  assert(Array.isArray(a)&&a.length&&a.every(row=>Array.isArray(row)&&row.length&&
    row.length===a[0].length&&row.every(valid)),'Expected a rectangular membership matrix');
}
function transpose(a) {
  matrix(a);
  return a[0].map((_,j)=>a.map(row=>row[j]));
}
function compose(a,b) {
  matrix(a);
  const columns=transpose(b);
  assert.equal(a[0].length,b.length);
  const contributions=a.map(row=>columns.map(col=>col.map((v,k)=>Math.min(row[k],v))));
  return {contributions,values:contributions.map(row=>row.map(terms=>Math.max(...terms)))};
}
function calculate({U,S,I}) {
  assert.equal(S.length,S[0].length);
  const E=compose(transpose(U),S);
  const R=compose(E.values,I);
  return {E,R,passes:R.values.map(row=>row.map(x=>x>.5))};
}
function firstDifference(result,reference) {
  for(const stage of ['E','R']) {
    const expected=reference[stage],actual=result[stage].values;
    matrix(expected);
    assert.equal(expected.length,actual.length);
    assert.equal(expected[0].length,actual[0].length);
    for(const [i,row] of actual.entries()) for(const [j,value] of row.entries()) {
      if(value!==expected[i][j]) return {stage,query:i+1,column:j+1,expected:expected[i][j],
        actual:value,contributions:result[stage].contributions[i][j]};
    }
  }
  return null;
}
function audit() {
  const inputs={U:[[0,0],[.8,0],[0,.8]],S:[[1,0,0],[0,1,.1],[0,.4,1]],
    I:[[0,0,0,0],[1,0,.5,0],[0,1,.5,0]]};
  const reference={E:[[0,.8,.1],[0,.4,.8]],R:[[.8,.1,.5,0],[.4,.8,.5,0]]};
  const result=calculate(inputs);
  const reversed=calculate({...inputs,S:transpose(inputs.S)});
  return {inputs,reference,result,firstDifference:firstDifference(result,reference),
    reversedDifference:firstDifference(reversed,reference)};
}

// SS-65. Each axis is a list of admissible settings. Linked parameters share an axis.
function product(axes) {
  let states=[[]];
  for(const axis of axes) {
    assert(Array.isArray(axis)&&axis.length&&states.length*axis.length<=4096,'Invalid or excessive grid');
    states=states.flatMap(row=>axis.map(v=>[...row,v]));
  }
  return states;
}
function envelopes(states) {
  assert(states.length);
  return Object.fromEntries(['E','R'].map(stage=>[stage,states[0][stage].values.map((row,i)=>
    row.map((_,j)=>{
      const x=states.map(r=>r[stage].values[i][j]);
      return [Math.min(...x),Math.max(...x)];
    }))]));
}
function bounds(low,high) {
  const cells=[];
  for(const key of ['U','S','I']) {
    matrix(low[key]);matrix(high[key]);
    assert.equal(low[key].length,high[key].length);
    assert.equal(low[key][0].length,high[key][0].length);
    low[key].forEach((row,i)=>row.forEach((v,j)=>{
      const upper=high[key][i][j];
      assert(v<=upper);
      if(v!==upper) cells.push({key,i,j,range:[v,upper]});
    }));
  }
  const limits=envelopes([calculate(low),calculate(high)]);
  const corners=product(cells.map(c=>c.range)).map(point=>{
    const m=structuredClone(low);
    cells.forEach(({key,i,j},k)=>{m[key][i][j]=point[k];});
    return calculate(m);
  });
  assert.deepEqual(envelopes(corners),limits);
  return {limits,corners:corners.length};
}
function sensitivity() {
  const input=(x,y)=>({U:[[1],[1]],S:[[x,0],[0,y]],I:[[1,0,1],[0,1,1]]});
  const low=input(.45,.8),high=input(.65,.9);
  // Two specified joint states. Mixing the high values would inflate the minimum across roles.
  const allowed=[[.45,.65],[.65,.45]];
  const linked=allowed.map(([x,y])=>calculate(input(x,y)));
  const degree=m=>Math.min(...calculate(m).R.values[0].slice(0,2));
  const interval=[degree(low),degree(high)];
  const degrees=product([[.45,.65],[.8,.9]]).map(([x,y])=>degree(input(x,y)));
  assert.deepEqual(interval,[Math.min(...degrees),Math.max(...degrees)]);
  return {low,high,independent:bounds(low,high),interval,crosses:interval[0]<=.5&&interval[1]>.5,
    linked:{allowed,limits:envelopes(linked),degrees:allowed.map(pair=>Math.min(...pair))}};
}
module.exports={transpose,calculate,firstDifference,audit,product,bounds,sensitivity};
