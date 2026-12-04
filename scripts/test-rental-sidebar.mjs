import assert from 'node:assert/strict';
import {sidebarData,renderSidebar} from '../rental-sidebar.js';
import {resolveFields,buildRenterCard,onRequestPost} from '../functions/api/renter-lead.js';
const listing={_id:'test123',address:{address:'123 Main',city:'Waco',stateCode:'TX'},marketRent:{amount:120000},deposit:{amount:120000}};
const context={applicationConfig:{combinedAppFeesValue:6500,holdingFeeValue:0}};
assert.equal(sidebarData(listing,context).total,246500);
assert.equal(sidebarData(listing,null).total,null);
assert.equal(sidebarData({...listing,deposit:{}},context).total,null);
assert.equal(sidebarData(listing,{applicationConfig:{combinedAppFeesValue:0}}).total,240000);
assert.doesNotMatch(renderSidebar({...listing,virtualTourUrl:'javascript:alert(1)'},context),/Virtual Tour|javascript:/);
assert.match(renderSidebar(listing,context),/\$2,465.00/);
const fields=resolveFields([{key:'desc',label:'Description',type:'text'},{key:'prospects',label:'Prospects',type:'persons'}],{});
const card=buildRenterCard({name:'Test Inquiry',email:'test@example.com',message:'Question'},listing,fields,'contact123');
assert.deepEqual(card.prospects,[{_id:'contact123'}]);assert.match(card.desc,/test123/);assert.match(card.desc,/test@example.com/);
assert.throws(()=>resolveFields([],{}));
let calls=0;const original=globalThis.fetch;globalThis.fetch=async()=>{calls++;throw Error('No network expected');};
try { const response=await onRequestPost({request:new Request('https://www.jrgrace.com/api/renter-lead',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'',email:'bad'})}),env:{}});assert.equal(response.status,400);assert.equal(calls,0);}finally{globalThis.fetch=original;}
console.log('Rental costs, missing fees, safe tour URLs, renter card mapping, and validation passed.');

const renterFields=resolveFields([{key:'notes',label:'Notes',type:'rich-text'},{key:'person',label:'Primary Contact',type:'person'}],{});
const renterCard=buildRenterCard({name:'Test',email:'test@example.com',message:'<script>test</script>'},listing,renterFields,'contact123');
assert.deepEqual(renterCard.person,{_id:'contact123'});
assert.match(renterCard.notes,/&lt;script&gt;/);
assert.doesNotMatch(renterCard.notes,/<script>/);
