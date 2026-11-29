function addtocart(button) {
  const card = button.closest(".food-card");
  const message = card.querySelector(".cartMessage");

  message.textContent = "Item added to cart!";
}