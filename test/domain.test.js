import {test} from 'node:test';
import assert from 'node:assert/strict';
import {todayIST,isDate,validateReading,validateSignup,slots,ranges,summarize} from '../server/domain.js';
const today='2027-01-01';
const valid={date:today,slot:slots[0],value:100};
test('reading accepts both boundaries and rejects missing, fractional or out-of-range values',()=>{
  for(const value of [40,600,100]) assert.equal(validateReading({...valid,value},today),null);
  for(const value of [39,601,100.2,'100',null,'']) assert.ok(validateReading({...valid,value},today));
});
test('rejects invalid calendar dates, future dates and unknown slots',()=>{
  for(const date of ['2027-01-02','2026-02-29','2026-13-01','2027-1-1',''])assert.ok(validateReading({...valid,date},today));
  assert.ok(isDate('2024-02-29'));
  assert.ok(validateReading({...valid,slot:'midnight'},today));
});
test('IST date crosses midnight independent of process timezone',()=>{
  assert.equal(todayIST(new Date('2026-12-31T18:29:59Z')),'2026-12-31');
  assert.equal(todayIST(new Date('2026-12-31T18:30:00Z')),'2027-01-01');
});
test('report windows include selected date and previous month across January and leap year',()=>{
  assert.deepEqual(ranges('2027-01-15'),{
    daily:{from:'2027-01-15',to:'2027-01-15'},
    monthToDate:{from:'2027-01-01',to:'2027-01-15'},
    previousMonth:{from:'2026-12-01',to:'2026-12-31'}});
  assert.deepEqual(ranges('2024-03-01').previousMonth,{from:'2024-02-01',to:'2024-02-29'});
});
test('reports calculate min, max, rounded mean, count and empty state',()=>{
  assert.deepEqual(summarize([{value:100},{value:121},{value:130}]),{highest:130,lowest:100,average:117,count:3});
  assert.deepEqual(summarize([{value:100},{value:101},{value:103}]),{highest:103,lowest:100,average:101.3,count:3});
  assert.deepEqual(summarize([]),{highest:null,lowest:null,average:null,count:0});
});
test('signup validates required fields and bcrypt byte length',()=>{
  const user={name:'Demo',email:'demo@example.com',password:'long-password'};
  assert.equal(validateSignup(user),null);
  assert.ok(validateSignup({...user,email:'not email'}));
  assert.ok(validateSignup({...user,password:'short'}));
  assert.ok(validateSignup({...user,password:'é'.repeat(37)}));
});
