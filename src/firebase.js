import { initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut } from "firebase/auth";
import { getFirestore, doc, setDoc, getDoc } from "firebase/firestore";

// TODO: Replace this with your actual Firebase config
const firebaseConfig = {
    apiKey: "AIzaSyB9Y5vSLA4h1idOBNu3LBGegmVsUdK9ER4",
    authDomain: "astro-neko.firebaseapp.com",
    projectId: "astro-neko",
    storageBucket: "astro-neko.firebasestorage.app",
    messagingSenderId: "308305932968",
    appId: "1:308305932968:web:9a54399473a7a545a1489d",
    measurementId: "G-TMEL50MJ0E"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export async function loginWithEmail(email, password) {
    return signInWithEmailAndPassword(auth, email, password);
}

export async function registerWithEmail(email, password) {
    return createUserWithEmailAndPassword(auth, email, password);
}

export async function logout() {
    return signOut(auth);
}

// User Data Sync functions
export async function saveUserDataToCloud(uid, gameData) {
    try {
        const userRef = doc(db, "users", uid);
        await setDoc(userRef, { gameData }, { merge: true });
    } catch (error) {
        console.error("Error saving to Firebase:", error);
    }
}

export async function loadUserDataFromCloud(uid) {
    try {
        const userRef = doc(db, "users", uid);
        const snapshot = await getDoc(userRef);
        if (snapshot.exists()) {
            return snapshot.data().gameData;
        }
    } catch (error) {
        console.error("Error loading from Firebase:", error);
    }
    return null;
}
