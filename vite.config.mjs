import demo from './demo.mjs'
export default {plugins:[demo()],server:{host:'127.0.0.1',port:5182,strictPort:true,fs:{deny:['.env','.env.*','**/.git/**','**/.demo-db*/**','**/*.pem']}}}