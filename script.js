// Mac Download Button Handler
document.getElementById('macDownload')?.addEventListener('click', function() {
    const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
    
    if (!isMac) {
        showModal();
    } else {
        alert('Download has been started!');
    }
});


// function that creates and displays the error modal
function showModal() {
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.id = 'errorModal';
    modal.innerHTML = `
        <div class="modal-content">
            <h2>Error</h2>
            <p>This device is not a Mac. The Mac version is only compatible with macOS devices.</p>
            <button class="modal-close" onclick="closeModal()">Close</button>
        </div>
    `;
    document.body.appendChild(modal);
    modal.style.display = 'block';
    
    modal.addEventListener('click', function(e) {
        if (e.target === modal) {
            closeModal();
        }
    });
}

function closeModal() {
    const modal = document.getElementById('errorModal');
    if (modal) {
        modal.style.display = 'none';
        modal.remove();
    }
}
