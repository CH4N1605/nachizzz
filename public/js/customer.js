
document.addEventListener("DOMContentLoaded", function () {

    // PRODUCT INFORMATION

    const PRICE = 3.00;

    const MIN_QUANTITY = 1;

    const MAX_QUANTITY = 20;


    // ORDER STATE

    let selectedFlavour = "Spicy";

    let quantity = 1;


    // HTML ELEMENTS

    const flavourCards =
        document.querySelectorAll(".flavour-card");

    const selectButtons =
        document.querySelectorAll(".select-product");

    const increaseButton =
        document.getElementById("increase");

    const decreaseButton =
        document.getElementById("decrease");

    const quantityDisplay =
        document.getElementById("quantity");

    const summaryTopping =
        document.getElementById("summary-topping");

    const summaryQuantity =
        document.getElementById("summary-quantity");

    const totalPrice =
        document.getElementById("total-price");

    const customerName =
        document.getElementById("customer-name");

    const confirmButton =
        document.getElementById("confirm-order");

    const orderStatus =
        document.getElementById("order-status");

    const confirmation =
        document.getElementById("order-confirmation");

    const orderReference =
        document.getElementById("order-reference");


    // FORMAT CURRENCY

    function formatCurrency(amount) {

        return "RM" + amount.toFixed(2);

    }


    // UPDATE ORDER SUMMARY

    function updateOrderSummary() {

        const total = PRICE * quantity;

        quantityDisplay.textContent = quantity;

        summaryTopping.textContent =
            selectedFlavour + " Nachos";

        summaryQuantity.textContent = quantity;

        totalPrice.textContent =
            formatCurrency(total);

        decreaseButton.disabled =
            quantity <= MIN_QUANTITY;

        increaseButton.disabled =
            quantity >= MAX_QUANTITY;

        decreaseButton.setAttribute(
            "aria-disabled",
            quantity <= MIN_QUANTITY
        );

        increaseButton.setAttribute(
            "aria-disabled",
            quantity >= MAX_QUANTITY
        );

    }

// SELECT FLAVOUR

function selectFlavour(flavour) {

    selectedFlavour = flavour;

    flavourCards.forEach(card => {

        const isSelected =
            card.dataset.flavour === flavour;

        card.classList.toggle(
            "selected",
            isSelected
        );

        card.setAttribute(
            "aria-pressed",
            String(isSelected)
        );

    });

    updateOrderSummary();

}

    flavourCards.forEach(card => {

        card.addEventListener("click", function () {

            selectFlavour(
                this.dataset.flavour
            );

        });

    });


    // PRODUCT SHOWCASE BUTTONS

    selectButtons.forEach(button => {

        button.addEventListener("click", function () {

            selectFlavour(
                this.dataset.flavour
            );

            document
                .getElementById("order")
                .scrollIntoView({
                    behavior: "smooth"
                });

        });

    });


    // INCREASE QUANTITY

    increaseButton.addEventListener("click", function () {

        if (quantity < MAX_QUANTITY) {

            quantity++;

            updateOrderSummary();

        }

    });


    // DECREASE QUANTITY

    decreaseButton.addEventListener("click", function () {

        if (quantity > MIN_QUANTITY) {

            quantity--;

            updateOrderSummary();

        }

    });


    // SHOW STATUS MESSAGE

    function showStatus(message) {

        orderStatus.textContent = message;

        orderStatus.hidden = false;

    }


    // DEMO ORDER SUBMISSION
    // NOT CONNECTED TO SUPABASE

    confirmButton.addEventListener("click", function () {

        const name = customerName.value.trim();

        if (!name) {

            showStatus(
                "Please enter your name before ordering."
            );

            customerName.focus();

            return;

        }


        if (name.length > 50) {

            showStatus("Name is too long.");

            return;

        }


        const order = {

            customerName: name,

            topping: selectedFlavour,

            quantity: quantity,

            unitPrice: PRICE,

            totalPrice: PRICE * quantity

        };


        console.log("Demo Order:", order);


        // DEMO ONLY

        showStatus(
            "Demo only: Order details are ready. No order has been submitted."
        );

        confirmation.hidden = true;

    });


    // INITIAL DISPLAY

    updateOrderSummary();

});
