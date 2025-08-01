document.addEventListener('DOMContentLoaded', () => {
    const video = document.getElementById('video');
    const canvas = document.getElementById('canvas');
    const snap = document.getElementById('snap');
    const checkInBtn = document.getElementById('checkInBtn');
    const checkOutBtn = document.getElementById('checkOutBtn');
    const userNameInput = document.getElementById('userName');
    const currentTimeSpan = document.getElementById('currentTime');
    const locationStatusSpan = document.getElementById('locationStatus'); // เพิ่มเข้ามาใหม่
    const checkinHistoryBody = document.getElementById('checkinHistory');
    const capturedImage = document.getElementById('capturedImage');
    const capturedImageContainer = document.getElementById('capturedImageContainer');
    const clearHistoryBtn = document.getElementById('clearHistoryBtn');
    const context = canvas.getContext('2d');

    let currentStream; // Store the media stream
    let capturedPhotoData = null; // To store the base64 image data
    let currentUserLocation = null; // To store current geolocation

    // --- กำหนดพิกัดของสถานที่ทำงานและรัศมี (ตัวอย่าง: Google (Vientiane) Office) ---
    // **สำคัญ:** คุณต้องเปลี่ยนค่าเหล่านี้ให้เป็นพิกัดจริงของสถานที่ที่คุณต้องการ!
    const TARGET_LATITUDE = 18.0070914;   // ละติจูดของสถานที่ทำงาน
    const TARGET_LONGITUDE = 102.6415367; // ลองจิจูดของสถานที่ทำงาน
    const ALLOWED_RADIUS_METERS = 50; // รัศมีที่อนุญาตให้เช็คอินได้ (เป็นเมตร)

    // --- ฟังก์ชันคำนวณระยะห่างระหว่างสองพิกัด (Haversine formula) ---
    function getDistance(lat1, lon1, lat2, lon2) {
        const R = 6371e3; // metres (รัศมีเฉลี่ยของโลก)
        const φ1 = lat1 * Math.PI / 180; // φ, λ in radians
        const φ2 = lat2 * Math.PI / 180;
        const Δφ = (lat2 - lat1) * Math.PI / 180;
        const Δλ = (lon2 - lon1) * Math.PI / 180;

        const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
                  Math.cos(φ1) * Math.cos(φ2) *
                  Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

        const d = R * c; // in metres
        return d;
    }

    // --- ฟังก์ชันเกี่ยวกับการเข้าถึงกล้อง ---
    async function setupCamera() {
        try {
            currentStream = await navigator.mediaDevices.getUserMedia({ video: true });
            video.srcObject = currentStream;
            video.play();
            snap.removeAttribute('disabled');
        } catch (err) {
            console.error("เกิดข้อผิดพลาดในการเข้าถึงกล้อง: ", err);
            alert("ไม่สามารถเข้าถึงกล้องได้ โปรดตรวจสอบการอนุญาต.");
            snap.setAttribute('disabled', true);
            checkInBtn.setAttribute('disabled', true);
            checkOutBtn.setAttribute('disabled', true);
        }
    }

    function stopCamera() {
        if (currentStream) {
            currentStream.getTracks().forEach(track => track.stop());
        }
    }

    snap.addEventListener('click', () => {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        capturedPhotoData = canvas.toDataURL('image/png');
        capturedImage.src = capturedPhotoData;
        capturedImageContainer.style.display = 'block';

        // เปิดใช้งานปุ่มเช็คอิน/เช็คเอาท์ หากตำแหน่งถูกต้อง
        checkGeolocationAndEnableButtons();
    });

    // --- ฟังก์ชันเกี่ยวกับการจัดการเวลา ---
    function updateCurrentTime() {
        const now = new Date();
        currentTimeSpan.textContent = now.toLocaleString('th-TH', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });
    }
    setInterval(updateCurrentTime, 1000);

    // --- ฟังก์ชันเกี่ยวกับการเข้าถึง Geolocation ---
    function getLocation() {
        if (navigator.geolocation) {
            locationStatusSpan.textContent = 'กำลังตรวจสอบตำแหน่ง...';
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    const { latitude, longitude } = position.coords;
                    currentUserLocation = { latitude, longitude };
                    const distance = getDistance(latitude, longitude, TARGET_LATITUDE, TARGET_LONGITUDE);

                    if (distance <= ALLOWED_RADIUS_METERS) {
                        locationStatusSpan.innerHTML = `<span class="text-success">อยู่ในพื้นที่เช็คอิน (${distance.toFixed(2)} เมตร)</span>`;
                        checkGeolocationAndEnableButtons(); // ตรวจสอบและเปิดใช้งานปุ่ม
                    } else {
                        locationStatusSpan.innerHTML = `<span class="text-danger">อยู่นอกพื้นที่เช็คอิน (${distance.toFixed(2)} เมตร)</span>`;
                        checkInBtn.setAttribute('disabled', true);
                        checkOutBtn.setAttribute('disabled', true);
                    }
                },
                (error) => {
                    console.error("เกิดข้อผิดพลาดในการเข้าถึงตำแหน่ง: ", error);
                    locationStatusSpan.innerHTML = '<span class="text-danger">ไม่สามารถเข้าถึงตำแหน่งได้</span>';
                    alert("ไม่สามารถเข้าถึงตำแหน่งได้ โปรดตรวจสอบการอนุญาตและเปิด GPS.");
                    checkInBtn.setAttribute('disabled', true);
                    checkOutBtn.setAttribute('disabled', true);
                },
                {
                    enableHighAccuracy: true, // พยายามใช้ตำแหน่งที่แม่นยำสูง
                    timeout: 5000,          // รอสูงสุด 5 วินาที
                    maximumAge: 0           // ไม่ใช้ตำแหน่งที่แคชไว้
                }
            );
        } else {
            locationStatusSpan.innerHTML = '<span class="text-danger">เบราว์เซอร์ไม่รองรับ Geolocation</span>';
            alert("เบราว์เซอร์ของคุณไม่รองรับ Geolocation.");
            checkInBtn.setAttribute('disabled', true);
            checkOutBtn.setAttribute('disabled', true);
        }
    }

    // ฟังก์ชันสำหรับตรวจสอบ Geolocation และเปิดใช้งานปุ่มเช็คอิน/เช็คเอาท์
    function checkGeolocationAndEnableButtons() {
        if (currentUserLocation && capturedPhotoData) {
            const distance = getDistance(currentUserLocation.latitude, currentUserLocation.longitude, TARGET_LATITUDE, TARGET_LONGITUDE);
            if (distance <= ALLOWED_RADIUS_METERS) {
                checkInBtn.removeAttribute('disabled');
                checkOutBtn.removeAttribute('disabled');
            } else {
                checkInBtn.setAttribute('disabled', true);
                checkOutBtn.setAttribute('disabled', true);
            }
        } else {
            checkInBtn.setAttribute('disabled', true);
            checkOutBtn.setAttribute('disabled', true);
        }
    }

    // --- ฟังก์ชันเกี่ยวกับการจัดการข้อมูล Local Storage ---
    function getCheckinData() {
        const data = localStorage.getItem('checkinHistory');
        return data ? JSON.parse(data) : [];
    }

    function saveCheckinData(data) {
        localStorage.setItem('checkinHistory', JSON.stringify(data));
    }

    function renderCheckinHistory() {
        const history = getCheckinData();
        checkinHistoryBody.innerHTML = ''; // Clear existing entries

        history.forEach((entry, index) => {
            const row = checkinHistoryBody.insertRow();
            row.insertCell(0).textContent = index + 1;
            row.insertCell(1).textContent = entry.userName || 'ไม่ระบุชื่อ';
            row.insertCell(2).textContent = entry.checkInTime || '-';
            row.insertCell(3).textContent = entry.checkOutTime || '-';

            const imgCell = row.insertCell(4);
            if (entry.photo) {
                const img = document.createElement('img');
                img.src = entry.photo;
                img.alt = "ภาพเช็คอิน";
                img.style.width = '100px';
                img.style.height = 'auto';
                img.classList.add('img-thumbnail');
                imgCell.appendChild(img);
            } else {
                imgCell.textContent = 'ไม่มีรูปภาพ';
            }
            // เพิ่มการแสดงพิกัดที่เช็คอิน
            row.insertCell(5).textContent = entry.location ? `${entry.location.latitude.toFixed(4)}, ${entry.location.longitude.toFixed(4)}` : 'ไม่มีข้อมูล';
        });
    }

    // --- Event Listeners สำหรับปุ่มเช็คอิน/เช็คเอาท์ ---
    checkInBtn.addEventListener('click', () => {
        const userName = userNameInput.value.trim();
        if (!userName) {
            alert('กรุณาใส่ชื่อผู้ใช้งาน');
            return;
        }
        if (!capturedPhotoData) {
            alert('กรุณาถ่ายภาพก่อนเช็คอิน');
            return;
        }
        if (!currentUserLocation) {
            alert('ไม่สามารถระบุตำแหน่งปัจจุบันได้ โปรดลองอีกครั้ง');
            return;
        }
        const distance = getDistance(currentUserLocation.latitude, currentUserLocation.longitude, TARGET_LATITUDE, TARGET_LONGITUDE);
        if (distance > ALLOWED_RADIUS_METERS) {
            alert(`คุณอยู่นอกพื้นที่เช็คอิน (${distance.toFixed(2)} เมตร)`);
            return;
        }

        const history = getCheckinData();
        const now = new Date();
        const newEntry = {
            id: Date.now(),
            userName: userName,
            checkInTime: now.toLocaleString('th-TH'),
            checkOutTime: null,
            photo: capturedPhotoData,
            location: currentUserLocation // บันทึกพิกัดที่เช็คอิน
        };
        history.push(newEntry);
        saveCheckinData(history);
        renderCheckinHistory();
        alert('เช็คอินเรียบร้อยแล้ว!');
        // Reset after check-in
        capturedPhotoData = null;
        capturedImage.src = '';
        capturedImageContainer.style.display = 'none';
        checkInBtn.setAttribute('disabled', true);
        checkOutBtn.setAttribute('disabled', true);
    });

    checkOutBtn.addEventListener('click', () => {
        const userName = userNameInput.value.trim();
        if (!userName) {
            alert('กรุณาใส่ชื่อผู้ใช้งาน');
            return;
        }
        if (!capturedPhotoData) {
            alert('กรุณาถ่ายภาพก่อนเช็คเอาท์');
            return;
        }
        if (!currentUserLocation) {
            alert('ไม่สามารถระบุตำแหน่งปัจจุบันได้ โปรดลองอีกครั้ง');
            return;
        }
        const distance = getDistance(currentUserLocation.latitude, currentUserLocation.longitude, TARGET_LATITUDE, TARGET_LONGITUDE);
        if (distance > ALLOWED_RADIUS_METERS) {
            alert(`คุณอยู่นอกพื้นที่เช็คเอาท์ (${distance.toFixed(2)} เมตร)`);
            return;
        }

        const history = getCheckinData();
        const lastCheckIn = history.slice().reverse().find(entry =>
            entry.userName === userName && entry.checkOutTime === null
        );

        if (lastCheckIn) {
            const now = new Date();
            lastCheckIn.checkOutTime = now.toLocaleString('th-TH');
            lastCheckIn.photoOut = capturedPhotoData; // Optional: store check-out photo
            lastCheckIn.locationOut = currentUserLocation; // Optional: store check-out location
            saveCheckinData(history);
            renderCheckinHistory();
            alert('เช็คเอาท์เรียบร้อยแล้ว!');
            // Reset after check-out
            capturedPhotoData = null;
            capturedImage.src = '';
            capturedImageContainer.style.display = 'none';
            checkInBtn.setAttribute('disabled', true);
            checkOutBtn.setAttribute('disabled', true);
        } else {
            alert('ไม่พบการเช็คอินที่ยังไม่ได้เช็คเอาท์สำหรับผู้ใช้งานนี้');
        }
    });

    clearHistoryBtn.addEventListener('click', () => {
        if (confirm('คุณแน่ใจหรือไม่ที่จะล้างประวัติการเช็คอินทั้งหมด?')) {
            localStorage.removeItem('checkinHistory');
            renderCheckinHistory();
            alert('ล้างประวัติเรียบร้อยแล้ว!');
        }
    });

    // --- Initial setup ---
    setupCamera();
    updateCurrentTime();
    getLocation(); // เรียกใช้งานเพื่อรับตำแหน่งเริ่มต้น
    renderCheckinHistory();

    // เรียก getLocation ซ้ำทุกๆ ช่วงเวลา หรือเมื่อต้องการตรวจสอบตำแหน่งใหม่ (เช่นเมื่อผู้ใช้คลิกถ่ายภาพ)
    // หรือคุณอาจจะใช้ navigator.geolocation.watchPosition เพื่อติดตามตำแหน่งตลอดเวลา
    // setInterval(getLocation, 10000); // ตัวอย่าง: อัปเดตตำแหน่งทุก 10 วินาที

    window.addEventListener('beforeunload', stopCamera);
});