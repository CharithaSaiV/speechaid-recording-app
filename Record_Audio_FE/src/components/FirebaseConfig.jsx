// firebaseConfig.js
import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyCf6SBKJIBIZjxTdfCt59TG7kZdNzIaatQ",
  authDomain: "speechaid-8111b.firebaseapp.com",
  projectId: "speechaid-8111b",
  storageBucket: "speechaid-8111b.firebasestorage.app",
  messagingSenderId: "317998607203",
  appId: "1:317998607203:web:a3400b7213cafb7e420156",
  measurementId: "G-VK5V0C68DW",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const provider = new GoogleAuthProvider();

export { auth, provider };
