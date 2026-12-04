import { fetchListings, listingPath } from '../_shared/rental-seo.js';
const BOARD = '3DaZoju2fMdFtQsYC';
const clean = (value, max) => typeof value === 'string' ? value.trim().slice(0,max) : '';
const normalized = value => String(value || '').toLowerCase().replace(/[^a-z0-9]/g,'');
const key = field => field.key || field.uuid;
const label = field => normalized(field.label || field.name);
async function aptly(path, token, body) {
  const response=await fetch(`https://core-api.getaptly.com${path}`,{method:body?'POST':'GET',headers:{'x-token':token,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
  if(!response.ok){
    const detail=await response.text();
    if(/api.{0,30}(not enabled|disabled)|enable.{0,20}api/i.test(detail))throw new Error('API is not enabled for the renter lead board');
    throw new Error(`Aptly ${path==='/api/contacts'?'contact':body?'card':'board access'} request failed (${response.status})`);
  }
  return response.json();
}
export function resolveFields(schema, configuration) {
  const candidates=[...(Array.isArray(schema)?schema:schema?.data||[]),...(configuration?.data?.fields||configuration?.fields||[])].filter(field=>!field.archived&&key(field));
  const fields=candidates.filter((field,index)=>candidates.findIndex(other=>key(other)===key(field))===index);
  const find=names=>fields.find(field=>names.includes(label(field)));
  const description=find(['description','inquirydetails','leaddescription','carddescription','notes']);
  const people=fields.filter(field=>['person','persons'].includes(normalized(field.type)));
  const contact=people.find(field=>['renter','renters','prospect','prospects','applicant','applicants','contact','contacts','lead','primarycontact','prospectivetenant','tenant','tenants'].includes(label(field))) || (people.length===1?people[0]:null);
  if(!description||!contact)throw new Error('Renter board contact/description mapping is not configured');
  return {description,contact,email:find(['email','emailaddress']),phone:find(['phone','phonenumber']),message:find(['message','inquirymessage']),source:find(['source','leadsource'])};
}
async function boardConfiguration(token) {
  const [schema,config]=await Promise.all([aptly(`/api/schema/${BOARD}`,token),aptly(`/api/board/${BOARD}/configuration`,token)]);
  return resolveFields(schema,config);
}
// Read-only readiness check: no contact data, credentials, or schema are exposed.
export async function onRequestGet({env}) {
  try {if(!env.APTLY_API_TOKEN)throw new Error('Missing credential');await boardConfiguration(env.APTLY_API_TOKEN);return Response.json({ready:true},{headers:{'Cache-Control':'no-store'}});}
  catch(error) {return Response.json({ready:false,reason:error.message},{status:503,headers:{'Cache-Control':'no-store'}});}
}
export function buildRenterCard(values, listing, fields, contactId) {
  const address=listing.address?.formattedAddress || listing.address?.address || listing.name;
  const description=['Website Renter Inquiry',`Name: ${values.name}`,`Email: ${values.email}`,`Phone: ${values.phone || 'Not provided'}`,`Property: ${address}`,`Listing ID: ${listing._id}`,`Page: https://www.jrgrace.com${listingPath(listing)}`,'Source: Rental listing sidebar — Contact us','',values.message].join('\n');
  const card={name:`${values.name} – ${address}`};
  card[key(fields.description)]=normalized(fields.description.type)==='richtext'
    ? description.split('\n').map(line=>'<p>'+line.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]))+'</p>').join('')
    : description;
  card[key(fields.contact)]=normalized(fields.contact.type)==='persons'?[{_id:contactId}]:{_id:contactId};
  if(fields.email)card[key(fields.email)]=values.email;
  if(fields.phone&&values.phone)card[key(fields.phone)]=values.phone;
  if(fields.message)card[key(fields.message)]=values.message;
  // Do not invent an enum option or workflow for this board.
  if(fields.source&&['text','string'].includes(normalized(fields.source.type)))card[key(fields.source)]='Website';
  return card;
}
export async function onRequestPost({request,env}) {
  const fallback={message:'We couldn’t send your inquiry right now. Please call 254-777-5577.'};
  const origin=request.headers.get('Origin');
  if(origin&&origin!==new URL(request.url).origin)return Response.json(fallback,{status:403});
  if(!request.headers.get('Content-Type')?.includes('application/json'))return Response.json(fallback,{status:415});
  let body;try{const raw=await request.text();if(raw.length>12000)return Response.json(fallback,{status:413});body=JSON.parse(raw);if(!body||typeof body!=='object')throw Error();}catch{return Response.json({message:'Please review your information and try again.'},{status:400});}
  if(clean(body.website,500))return Response.json({reference:cardId,message:'Thank you! Your inquiry has been received.'});
  const values={name:clean(body.name,120),email:clean(body.email,180).toLowerCase(),phone:clean(body.phone,40),message:clean(body.message,2000)};
  const listingId=clean(body.listingId,80);
  if(!values.name||!/^\S+@\S+\.\S+$/.test(values.email)||!values.message||!listingId||(values.phone&&values.phone.replace(/\D/g,'').length<7))return Response.json({message:'Please enter your name, valid email, message, and a valid phone number if provided.'},{status:400});
  if(!env.APTLY_API_TOKEN)return Response.json(fallback,{status:503});
  try {
    const listing=(await fetchListings()).find(item=>item._id===listingId);
    if(!listing)return Response.json({message:'This home is no longer published. Please browse our current homes or call us.'},{status:409});
    const fields=await boardConfiguration(env.APTLY_API_TOKEN);
    const parts=values.name.split(/\s+/),firstname=parts.shift(),lastname=parts.join(' ');
    const result=await aptly('/api/contacts',env.APTLY_API_TOKEN,{firstname,lastname,email:values.email,...(values.phone?{phone:[{number:values.phone,type:'mobile'}]}:{})});
    const contact=result.data||result,contactId=contact._id||contact.uuid;
    if(!contactId)throw new Error('Missing contact ID');
    const created=await aptly(`/api/board/${BOARD}`,env.APTLY_API_TOKEN,buildRenterCard(values,listing,fields,contactId));
    const cardId=created.data?._id || created._id;
    if(!cardId)throw new Error('Missing card confirmation');
    return Response.json({reference:cardId,message:'Thank you! Your inquiry has been sent to J R Grace Realty. Our leasing team will follow up with you.'});
  }catch(error){console.error('Renter inquiry integration failed:',error.message);return Response.json({...fallback,diagnostic:error.message},{status:502});}
}
