// Picks the backend automatically. Replace YOUR_USERNAME with your PythonAnywhere username.
window.XYZ_API_URL = ["localhost", "127.0.0.1"].includes(location.hostname)
  ? "http://127.0.0.1:5000/api"
  : "https://YOUR_USERNAME.pythonanywhere.com/api";
