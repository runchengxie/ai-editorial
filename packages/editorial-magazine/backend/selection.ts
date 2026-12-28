import { JINA_PREFIX } from "@aihot/backend/lib/jina-url";
import { sourceAccessPaused } from "@aihot/backend/lib/source-access";
import{publicUrl,audience}from'@aihot/backend/publication/daily';
import{TOPIC_FILTERED_SOURCES,MAGAZINE_TOPICS,FINANCIAL_RELEASE_SOURCES,FINANCIAL_EDITORIAL_SOURCES,FINANCIAL_WORKFLOW_TOPICS,RESEARCH_SOURCES,COMMUNITY_SOURCES}from'@aihot/industry/magazine';
import type{Candidate}from'@aihot/backend/sources/types';import type{Packet,Evidence}from'../contracts.ts';
export interface ListingCandidate{source:{id:string;name:string;tier:string;kind:string;config:Record<string,any>;owner_entity_id?:string|null};c:Candidate;}
export function sourceAccess(source:any):'excluded'|'paused'|'allowed' {
 if(source.enabled===false)return 'excluded';
 const c=source.config??{};
 const u=URL.parse(source.kind==='rss'?c.feedUrl:c.url);
 if(!u||!['http:','https:'].includes(u.protocol)||u.username||u.password||u.hostname.replace(/\.$/,'')===new URL(JINA_PREFIX).hostname)return 'excluded';
 const supported=source.kind==='rss'
  || source.kind==='web_list'&&c.fetchVia!=='jina'&&(c.parseMode===undefined||c.parseMode==='html')&&c.adapter===undefined
  || source.kind==='json_list'&&c.mode==='json_api'&&(!c.method||c.method==='GET')&&u.origin==='https://api.github.com'&&/^\/repos\/[^/]+\/[^/]+\/releases$/.test(u.pathname);
 if(!supported)return 'excluded';
 return sourceAccessPaused(u)?'paused':'allowed';
}
export function sourceAllowed(source:any):boolean{return sourceAccess(source)==='allowed';}
export function sourceAudience(row:ListingCandidate):Evidence['audience']{
 if(FINANCIAL_RELEASE_SOURCES.has(row.source.id))return 'finance';
 if(row.source.kind==='json_list')return 'development';
 const title=row.c.title;
 if(!/data cent(?:er|re)|nuclear|electricity|\bsues\b|lawsuit|antitrust|数据中心|起诉/i.test(title)&&
  (FINANCIAL_WORKFLOW_TOPICS.test(title)||(FINANCIAL_EDITORIAL_SOURCES.has(row.source.id)&&FINANCIAL_WORKFLOW_TOPICS.test(title+' '+(row.c.excerpt??'')))))return 'finance';
 return audience(title);
}
export function evidenceTextLimit(kind:Packet['kind'],index:number):number{return index<(kind==='daily'?12:20)?6000:1400;}
export function planBodyReads(rows:ListingCandidate[],kind:Packet['kind']):Set<string>{
 const reads=new Set<string>(),deep=kind==='daily'?12:20;let extra=0;
 rows.forEach((row,index)=>{
  if(row.c.bodyText||RESEARCH_SOURCES.has(row.source.id))return;
  if(index<deep)reads.add(row.c.url);
  else if((row.c.excerpt??'').trim().length<400&&extra<(kind==='daily'?4:8)){reads.add(row.c.url);extra++;}
 });return reads;
}
export function sourceRelevant(r:ListingCandidate):boolean{const text=r.c.title+' '+(r.c.excerpt??'')+' '+(r.c.bodyText??'').slice(0,2000);return !TOPIC_FILTERED_SOURCES.has(r.source.id)||MAGAZINE_TOPICS.test(text)||(FINANCIAL_EDITORIAL_SOURCES.has(r.source.id)&&FINANCIAL_WORKFLOW_TOPICS.test(text));}
export interface SelectionStats{input:number;invalidUrl:number;irrelevant:number;eligible:number;selected:number;duplicateUrl:number;duplicateEvent:number;sourceCap:number;publisherCap:number;laneCap:number;capacity:number;}
export function selectCandidates(rows:ListingCandidate[],kind:Packet['kind'],onStats?:(stats:SelectionStats)=>void):ListingCandidate[]{
 const stats:SelectionStats={input:rows.length,invalidUrl:0,irrelevant:0,eligible:0,selected:0,duplicateUrl:0,duplicateEvent:0,sourceCap:0,publisherCap:0,laneCap:0,capacity:0};
 const sorted=rows.filter(r=>{if(!publicUrl(r.c.url)){stats.invalidUrl++;return false;}if(!sourceRelevant(r)){stats.irrelevant++;return false;}stats.eligible++;return true;})
  .sort((a,b)=>(b.source.tier==='T1'?1:0)-(a.source.tier==='T1'?1:0)||(b.c.publishedAt?.getTime()??0)-(a.c.publishedAt?.getTime()??0)||a.c.url.localeCompare(b.c.url)||a.source.id.localeCompare(b.source.id));
 const groups={finance:[]as ListingCandidate[],development:[]as ListingCandidate[],general:[]as ListingCandidate[],research:[]as ListingCandidate[],community:[]as ListingCandidate[]};
 for(const row of sorted)groups[RESEARCH_SOURCES.has(row.source.id)?'research':COMMUNITY_SOURCES.has(row.source.id)?'community':sourceAudience(row)].push(row);
 const selected:ListingCandidate[]=[],urls=new Set<string>(),events=new Set<string>(),counts=new Map<string,number>(),publishers=new Map<string,number>();
 const cycle=['finance','development','development','general','research','community']as const,limit=kind==='daily'?30:60,laneCounts={research:0,community:0};
 while(selected.length<limit&&Object.values(groups).some(g=>g.length))for(const group of cycle){
  if((group==='research'||group==='community')&&laneCounts[group]>=(kind==='daily'?2:3)){stats.laneCap+=groups[group].length;groups[group].length=0;continue;}
  const queue=groups[group];while(queue.length&&selected.length<limit){
   const row=queue.shift()!,url=publicUrl(row.c.url)!;const title=row.c.title.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');const event=title.length>=36?title:url;
   const location=new URL(url);const publisher=row.source.owner_entity_id||(location.hostname==='github.com'?'github:'+location.pathname.split('/')[1].toLowerCase():location.hostname.replace(/^www\./,''));
   if(urls.has(url)){stats.duplicateUrl++;continue;}
   if(events.has(event)){stats.duplicateEvent++;continue;}
   if((counts.get(row.source.id)??0)>=(kind==='daily'?2:3)){stats.sourceCap++;continue;}
   if((publishers.get(publisher)??0)>=(kind==='daily'?4:6)){stats.publisherCap++;continue;}
   selected.push(row);if(group==='research'||group==='community')laneCounts[group]++;urls.add(url);events.add(event);counts.set(row.source.id,(counts.get(row.source.id)??0)+1);publishers.set(publisher,(publishers.get(publisher)??0)+1);break;
  }
 }
 stats.selected=selected.length;stats.capacity=Object.values(groups).reduce((n,g)=>n+g.length,0);onStats?.(stats);
 return selected;
}
