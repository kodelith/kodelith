
function addToCart(name, price, button) {
    let cart = JSON.parse(localStorage.getItem("cart")) || [];

    let item = cart.find(food => food.name === name);

    if (item) {
        item.quantity++;
    } else {
        cart.push({
            name: name,
            price: price,
            quantity: 1
        });
    }

    localStorage.setItem("cart", JSON.stringify(cart));

    const card = button.closest(".food-card");
    const message = card.querySelector(".cartMessage");

    message.textContent = "Item added to cart!";
    message.style.display = "block";
}


function displayCart() {
    let cart = JSON.parse(localStorage.getItem("cart")) || [];

    let container = document.getElementById("cartItems");
    let totalElement = document.getElementById("total");

    if (!container || !totalElement) return;

    container.innerHTML = "";
    let total = 0;

    cart.forEach((item, index) => {
        total += item.price * item.quantity;

        container.innerHTML += `
            <div class="cart-item">
                <div class="cart-info">
                    <h3>${item.name}</h3>
                    <p>Rs. ${item.price} each</p>
                </div>

                <div class="quantity-controls">
                    <button onclick="removeItem(${index})">−</button>
                    <span>${item.quantity}</span>
                    <button onclick="addMore(${index})">+</button>
                </div>

                <strong>Rs. ${item.price * item.quantity}</strong>
            </div>
        `;
    });

    totalElement.textContent = "Total: Rs. " + total;
}


function addMore(index) {
    let cart = JSON.parse(localStorage.getItem("cart")) || [];

    if (!cart[index]) return;

    cart[index].quantity++;

    localStorage.setItem("cart", JSON.stringify(cart));

    displayCart();
}


function removeItem(index) {
    let cart = JSON.parse(localStorage.getItem("cart")) || [];

    if (!cart[index]) return;

    cart[index].quantity--;

    if (cart[index].quantity <= 0) {
        cart.splice(index, 1);
    }

    localStorage.setItem("cart", JSON.stringify(cart));

    displayCart();
}


function placeOrder() {
    let cart = JSON.parse(localStorage.getItem("cart")) || [];

    if (cart.length === 0) return;

    document.getElementById("orderStatus").style.display = "block";
}


function showPayment() {
    document.getElementById("payment").style.display = "block";
}


document.addEventListener("DOMContentLoaded", displayCart);
