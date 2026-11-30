
// CART STORAGE (works with normal localStorage and Kodelith preview)
const cartStorage = (() => {
    try {
        const storage = window.localStorage;
        storage.setItem("__cart_test", "1");
        storage.removeItem("__cart_test");
        return storage;
    } catch (error) {
        const memory = window.__restaurantCartMemory ||
            (window.__restaurantCartMemory = {});

        return {
            getItem(key) {
                return memory[key] ?? null;
            },
            setItem(key, value) {
                memory[key] = String(value);
            },
            removeItem(key) {
                delete memory[key];
            }
        };
    }
})();

function getCart() {
    try {
        return JSON.parse(cartStorage.getItem("cart")) || [];
    } catch {
        return [];
    }
}

function saveCart(cart) {
    cartStorage.setItem("cart", JSON.stringify(cart));
}

// MENU PAGE
function addtocart(button) {
    const card = button.closest(".food-card");
    if (!card) return;

    const name = card.querySelector(".name")
        .textContent.replace(/-/g, "").trim();

    const price = Number(
        card.querySelector(".price").textContent.replace(/[^\d]/g, "")
    );

    const message = card.querySelector(".cartMessage");
    let cart = getCart();

    if (button.textContent.trim() === "BUY NOW") {
        const existing = cart.find(item => item.name === name);

        if (existing) {
            existing.quantity++;
        } else {
            cart.push({ name, price, quantity: 1 });
        }

        button.textContent = "REMOVE";

        if (message) {
            message.textContent = "Item added to cart!";
            message.style.display = "block";
        }
    } else {
        cart = cart.filter(item => item.name !== name);

        button.textContent = "BUY NOW";

        if (message) {
            message.textContent = "";
            message.style.display = "none";
        }
    }

    saveCart(cart);
}

// Make inline onclick="addtocart(this)" work
window.addtocart = addtocart;

// UPDATE MENU BUTTONS
function updateMenuButtons() {
    const cart = getCart();

    document.querySelectorAll(".food-card").forEach(card => {
        const button = card.querySelector(".buy");
        const message = card.querySelector(".cartMessage");

        if (!button) return;

        const name = card.querySelector(".name")
            .textContent.replace(/-/g, "").trim();

        const exists = cart.some(item => item.name === name);

        button.textContent = exists ? "REMOVE" : "BUY NOW";

        if (message) {
            message.textContent = exists ? "Item added to cart!" : "";
            message.style.display = exists ? "block" : "none";
        }
    });
}

// CART PAGE
function createCartPage() {
    const heading = document.querySelector(".centre");
    if (!heading || heading.textContent.trim() !== "CART") return;

    const container = document.createElement("div");
    container.id = "cartItems";

    const total = document.createElement("h2");
    total.id = "total";

    const orderButton = document.createElement("button");
    orderButton.type = "button";
    orderButton.textContent = "ORDER";
    orderButton.id = "orderButton";

    const status = document.createElement("div");
    status.id = "orderStatus";
    status.style.display = "none";
    status.style.margin = "20px 0";
    status.innerHTML = `
        <h2>Order placed successfully!</h2>
        <p>Your delivery is on the way.</p>
    `;

    const paymentButton = document.createElement("button");
    paymentButton.type = "button";
    paymentButton.textContent = "PAY NOW";
    paymentButton.style.display = "none";

    const payment = document.createElement("div");
    payment.id = "payment";
    payment.style.display = "none";

    heading.after(container, total, orderButton, status, paymentButton, payment);

    orderButton.addEventListener("click", placeOrder);
    paymentButton.addEventListener("click", showPayment);

    displayCart();
}

// DISPLAY CART ITEMS
function displayCart() {
    const container = document.getElementById("cartItems");
    const totalElement = document.getElementById("total");

    if (!container || !totalElement) return;

    const cart = getCart();
    container.innerHTML = "";

    let total = 0;

    if (cart.length === 0) {
        container.textContent = "Your cart is empty.";
    }

    cart.forEach((item, index) => {
        total += item.price * item.quantity;

        const itemBox = document.createElement("div");
        itemBox.className = "cart-item";

        const name = document.createElement("h3");
        name.textContent = item.name;

        const price = document.createElement("p");
        price.textContent = "₹" + item.price + " each";

        const quantity = document.createElement("span");
        quantity.textContent = " Quantity: " + item.quantity + " ";

        const minus = document.createElement("button");
        minus.type = "button";
        minus.textContent = "-";
        minus.addEventListener("click", () => decreaseQuantity(index));

        const plus = document.createElement("button");
        plus.type = "button";
        plus.textContent = "+";
        plus.addEventListener("click", () => addMore(index));

        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "REMOVE";
        remove.addEventListener("click", () => removeItem(index));

        itemBox.append(name, price, minus, quantity, plus, remove);
        container.appendChild(itemBox);
    });

    totalElement.textContent = "Total: ₹" + total;
}

// ADD MORE
function addMore(index) {
    const cart = getCart();

    if (!cart[index]) return;

    cart[index].quantity++;
    saveCart(cart);
    displayCart();
}

// DECREASE QUANTITY
function decreaseQuantity(index) {
    const cart = getCart();

    if (!cart[index]) return;

    cart[index].quantity--;

    if (cart[index].quantity <= 0) {
        cart.splice(index, 1);
    }

    saveCart(cart);
    displayCart();
}

// REMOVE ITEM
function removeItem(index) {
    const cart = getCart();

    cart.splice(index, 1);
    saveCart(cart);
    displayCart();
}

// ORDER
function placeOrder() {
    const cart = getCart();

    if (cart.length === 0) {
        alert("Your cart is empty!");
        return;
    }

    document.getElementById("orderStatus").style.display = "block";
    document.querySelector("#orderStatus").scrollIntoView({
        behavior: "smooth",
        block: "center"
    });

    document.getElementById("orderButton").style.display = "none";
    document.querySelector("#orderStatus").nextElementSibling.style.display =
        "inline-block";
}

// DEMO PAYMENT QR
function showPayment() {
    const payment = document.getElementById("payment");

    payment.style.display = "block";
    payment.innerHTML = `
        <h2>Scan QR to Pay</h2>
        <p>Demo QR code — not a real payment code.</p>
        <div id="demoQR" style="
            width:210px;
            height:210px;
            display:grid;
            grid-template-columns:repeat(21, 1fr);
            border:8px solid white;
            background:white;
        "></div>
        <p>Demo payment only</p>
    `;

    const qr = document.getElementById("demoQR");

    for (let i = 0; i < 441; i++) {
        const pixel = document.createElement("div");
        pixel.style.background = Math.random() > 0.5 ? "#111" : "#fff";
        qr.appendChild(pixel);
    }

    payment.scrollIntoView({
        behavior: "smooth",
        block: "center"
    });
}

// START
document.addEventListener("DOMContentLoaded", () => {
    updateMenuButtons();
    createCartPage();
});
