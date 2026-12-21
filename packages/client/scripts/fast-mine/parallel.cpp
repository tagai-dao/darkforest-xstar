// BLS game map only. Eight independent workers share an immutable MiMC table.
#include <array>
#include <cstdint>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <mutex>
#include <sstream>
#include <thread>
#include <gmpxx.h>
using U=uint64_t;
using W=__uint128_t;
using F=std::array<U,4>;
F mod,threshold,one,constants[1000];
U negInv;
F limbs(const mpz_class& v){
 F z{};size_t n=0;
 if(v<0 || mpz_sizeinbase(v.get_mpz_t(),2)>256)throw std::runtime_error("field overflow");
 mpz_export(z.data(),&n,-1,sizeof(U),0,0,v.get_mpz_t());return z;
}
inline bool less(F a,F b){
 for(int i=3;i>=0;i--)if(a[i]!=b[i])return a[i]<b[i];
 return false;
}
inline F reduce(F a){
 F z;U borrow=0;
 for(int i=0;i<4;i++){W x=W(a[i])-mod[i]-borrow;z[i]=U(x);borrow=U(x>>127);}
 return borrow?a:z;
}
inline F add(F a,F b){
 U c=0;
 for(int i=0;i<4;i++){W t=W(a[i])+b[i]+c;a[i]=U(t);c=U(t>>64);}
 return reduce(a); // 2p < 2^256
}
// Montgomery multiplication, R = 2^256.
inline F mul(F a,F b){
 U t[5]={};
 #pragma clang loop unroll(full)
 for(int i=0;i<4;i++){
  U c=0;
  for(int j=0;j<4;j++){W v=W(a[j])*b[i]+t[j]+c;t[j]=U(v);c=U(v>>64);}
  const W top=W(t[4])+c;const U q=t[0]*negInv;c=0;
  for(int j=0;j<4;j++){W v=W(q)*mod[j]+t[j]+c;if(j)t[j-1]=U(v);c=U(v>>64);}
  W v=top+c;t[3]=U(v);t[4]=U(v>>64);
 }
 return reduce({t[0],t[1],t[2],t[3]});
}
inline F pow5(F v){F t=mul(v,v);return mul(mul(t,t),v);}
inline void mix(F& l,F& r){
 for(int i=0;i<999;i++){F next=add(r,pow5(add(l,constants[i])));r=l;l=next;}
}
mpz_class p("52435875175126190479447740508185965837690552500527637822603658699938581184513");
F field(mpz_class n){return limbs(((n+p)<<256)%p);}
std::mutex in,out;
void worker(){
 while(true){
  int x,y,s;
  {std::lock_guard<std::mutex> g(in);if(!(std::cin>>x>>y>>s))return;}
  if(x< -100200||x>100200||y< -100200||y>100200||(s!=128&&s!=16))std::abort();
  std::ostringstream row;
  row<<"["<<x<<","<<y<<","<<s<<",[";
  bool first=true;F base=field(y);
  for(int i=x;i<x+s;i++){
   F a=field(i),b{};mix(a,b);b=add(b,pow5(add(a,constants[999])));
   F v=add(a,base);
   for(int j=y;j<y+s;j++){
    F l=v,r=b;mix(l,r);v=add(v,one);
    const F h=mul(l,{1,0,0,0});
    if(!less(h,threshold))continue;
    if(!first)row<<",";
    first=false;row<<"["<<i<<","<<j<<",\""<<std::hex<<std::setfill('0');
    for(int k=3;k>=0;k--)row<<std::setw(16)<<h[k];
    row<<std::dec<<"\"]";
   }
  }
  std::lock_guard<std::mutex> g(out);std::cout<<row.str()<<"]]"<<std::endl;
 }
}
int main(int argc,char**argv){
 if(argc!=3)return 2;
 mod=limbs(p);threshold=limbs(p/16384);one=field(1);
 U inv=1;for(int i=0;i<6;i++)inv*=2-mod[0]*inv;negInv=0-inv;
 std::ifstream input(argv[1]);mpz_class key(argv[2]),n;
 if(key<=0||key>9007199254740991UL)return 2;
 for(int i=0;i<999;i++){if(!(input>>n))return 2;constants[i]=field(n+key);}
 constants[999]=field(key);
 std::cin.tie(nullptr);
 std::array<std::thread,8> workers;
 for(auto& t:workers)t=std::thread(worker);
 for(auto& t:workers)t.join();
}
