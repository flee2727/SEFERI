import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEMO_COMPANY_CODE } from '../data/seed';
export type AppDataMode='demo'|'live';
export interface SessionSecurityContext { mode:AppDataMode; uid:string|null; companyCode:string|null; role:'admin'|'manager'|'driver'|'viewer'|null; isDemoUser:boolean; }
const PREFIX={demo:'@seferi_v20_demo:',live:'@seferi_v20_live:'};
export function normalizeCompanyCode(code?:string|null):string|null{if(typeof code!=='string')return null;const c=code.trim().toUpperCase();return c||null;}
export class DataModeGuard {
 private static ctx:SessionSecurityContext={mode:'demo',uid:null,companyCode:null,role:null,isDemoUser:true};
 static setSessionContext(input:Partial<SessionSecurityContext>):SessionSecurityContext{const companyCode=normalizeCompanyCode(input.companyCode);const uid=input.uid??null;const demo=input.isDemoUser===true||input.mode==='demo'||!uid||uid.startsWith('usr_demo_')||!companyCode||companyCode===DEMO_COMPANY_CODE;this.ctx={mode:demo?'demo':'live',uid,companyCode,role:input.role??null,isDemoUser:demo};return this.getContext();}
 static getContext(){return {...this.ctx};}
 static isLiveMode(){return this.ctx.mode==='live'&&!this.ctx.isDemoUser&&!!this.ctx.uid&&!!this.ctx.companyCode;}
 static getScopedStorageKey(key:string,mode?:AppDataMode){const m=mode??this.ctx.mode;return `${PREFIX[m]}${this.ctx.companyCode??'UNASSIGNED'}:${key}`;}
 static assertSafeFirestoreWrite<T extends Record<string,unknown>>(collectionName:string,payload:T):T{const c=this.ctx;if(!this.isLiveMode()||!c.companyCode)throw new Error(`[SEFERI_GUARD] Demo/geçersiz oturumda ${collectionName} yazması engellendi.`);const code=normalizeCompanyCode(typeof payload.companyCode==='string'?payload.companyCode:null);if(!code)throw new Error('[SEFERI_GUARD] companyCode içermeyen Firestore yazması engellendi.');if(payload.isDemo===true||code===DEMO_COMPANY_CODE||code?.startsWith('DEMO'))throw new Error('[SEFERI_GUARD] Demo verisi canlı Firestore’a yazılamaz.');if(code&&code!==c.companyCode)throw new Error('[SEFERI_GUARD] Şirketler arası veri izolasyonu ihlali.');return payload;}
 static async clearDemoStorageOnly(){const keys=await AsyncStorage.getAllKeys();const demo=keys.filter(k=>k.startsWith(PREFIX.demo));if(demo.length)await AsyncStorage.multiRemove(demo);}
}
