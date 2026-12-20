/*! boot: hide the page until the customer's details are applied (max 2.5 s). */
(function(d){var h=d.documentElement;h.className=h.className.replace('no-js','js t-wait');
setTimeout(function(){h.classList.remove('t-wait')},2500);})(document);
