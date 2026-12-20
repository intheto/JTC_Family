import {db,type Profile} from './db'
export default function Board({me}:{me:Profile}){
 return <main className="login-page"><div><h1>{me.names[me.slot]}님, 반가워요!</h1>
 <button className="primary" onClick={()=>db!.auth.signOut({scope:'local'})}>로그아웃</button></div></main>
}
