'use strict';
const boundaries=require('./boundaries');
const sufficiency=require('./sufficiency');
const combination=require('./combination');
async function report() {
  return {version:'1.2.0',synthetic:true,boundaries:await boundaries.run(),
    sufficiency:sufficiency.run(),combination:combination.run()};
}
module.exports=report;
if(require.main===module) report().then(r=>console.log(JSON.stringify(r,null,2)))
  .catch(e=>{console.error(e.message);process.exitCode=1;});
