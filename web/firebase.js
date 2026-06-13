// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
    apiKey: "AIzaSyCfLOX4bMoc3cpIsAUdYp6_F3im1Y_DGJY",
    authDomain: "bid-and-proposal.firebaseapp.com",
    projectId: "bid-and-proposal",
    storageBucket: "bid-and-proposal.firebasestorage.app",
    messagingSenderId: "1073429214601",
    appId: "1:1073429214601:web:5901cde905ffc84cf49d58",
    measurementId: "G-7HEY1R8EDG"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);