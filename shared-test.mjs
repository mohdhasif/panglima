import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite()
try{
await db.exec("create role authenticated;create role anon;create role service_role")
await db.exec(readFileSync('schema.sql','utf8'))
const id=crypto.randomUUID()
await db.query("insert into panglima.member(id,email,info) values($1,'fake@example.test',$2)",[id,{name:'Test',phone:'0123456789',username:'test',broker:'Demo',kind:'Demo',state:'Selangor',currency:'USD',capital:100,source:'Other'}])
assert.equal((await db.query("select count(*) n from panglima.mail")).rows[0].n,1)
assert.equal((await db.query("select panglima.api($1,'me')->>'status' st",[id])).rows[0].st,'verify')
await db.exec("set role authenticated")
await assert.rejects(db.query('select * from panglima.member'))
await db.exec('reset role')
console.log('PASS isolated schema, insert, notification, restricted access')
}catch(e){console.error(e.message,e.position);process.exitCode=1}finally{await db.close()}