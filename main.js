const mobileButtons = document.querySelectorAll(".ctrl-btn");

function setVirtualKey(keyCode, isPressed, btn) {
    pressedKeys[keyCode] = isPressed;
    if (btn) {
        btn.classList.toggle("active", isPressed);
    }
    if (isPressed && keyCode === "13") {
        enterPressedInitially = true;
        audioElement.play().catch(function() {});
    }
}

mobileButtons.forEach(function(btn) {
    const keyCode = btn.dataset.key;

    btn.addEventListener("pointerdown", function(e) {
        e.preventDefault();
        if (btn.setPointerCapture) {
            btn.setPointerCapture(e.pointerId);
        }
        setVirtualKey(keyCode, true, btn);
    });

    btn.addEventListener("pointerup", function(e) {
        e.preventDefault();
        setVirtualKey(keyCode, false, btn);
    });

    btn.addEventListener("pointercancel", function() {
        setVirtualKey(keyCode, false, btn);
    });
});
