"""Run against a local mock store on port 3000 using Python Playwright and Chromium."""
import os

from playwright.sync_api import expect, sync_playwright


def run(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 820},
                            is_mobile=True, has_touch=True, reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def fits():
        expect(page.locator("main")).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), page.url

    def visit(path):
        response = page.goto("http://localhost:3000" + path, wait_until="domcontentloaded")
        assert response.ok, path
        fits()

    def choose(value):
        page.locator(f'label:has(input[name="choice"][value="{value}"])').click()

    visit("/search?q=laptop+zzq987missing+zzq654missing+under+50000")
    expect(page.locator('main .state input[name="q"]')).to_be_visible()
    expect(page.get_by_text("Other available laptops", exact=True)).to_be_visible()
    visit("/search?q=laptop+zzq987missing+zzq654missing+under+100")
    expect(page.get_by_text("Other available laptops", exact=True)).to_have_count(0)
    visit("/cart")
    page.locator('main a[href="/renewed"]').first.click()
    page.wait_for_url("**/renewed")
    expect(page.locator(".unit-condition").first).to_contain_text("Battery")
    fits()
    page.locator('.product-card .name a[href^="/renewed/"]').first.click()
    page.wait_for_url("**/renewed/*")
    expect(page.locator(".back-link")).to_have_attribute("href", "/renewed")
    expect(page.locator("#passport")).to_have_count(1)
    fits()
    page.locator(".buy-main").first.click()
    page.get_by_text("View cart", exact=True).first.click()
    page.wait_for_url("**/cart")
    page.reload()
    expect(page.locator(".cart-line")).to_have_count(1)
    fits()
    page.locator('#cart-go button.btn-primary[type="submit"]').first.click()
    page.locator("#contactName").fill("Local Test")
    phone = page.locator("#guestPhone")
    phone.fill("0712")
    phone.blur()
    expect(phone).to_have_attribute("aria-invalid", "true")
    phone.fill("0712345678")
    expect(page.locator("#phone-help")).to_have_count(0)
    total = page.locator("[name=expectedTotal]")
    original = int(total.input_value())
    page.locator("label:has(input[name=addVat])").click()
    taxed = int(total.input_value())
    assert taxed > original
    choose("delivery")
    expect(page.locator("#recipient")).to_have_value("Local Test")
    expect(page.locator("#addressPhone")).to_have_value("0712345678")
    page.locator("#recipient").fill("Other Recipient")
    page.locator("#street").fill("Sample street")
    area = page.locator("#areaSearch")
    area.fill("Kilimani")
    page.locator(".area-option").first.click()
    expect(total).to_have_value(str(taxed + 250))
    fits()
    choose("shop")
    expect(total).to_have_value(str(taxed))
    assert page.locator("#street").is_disabled()
    choose("delivery")
    expect(page.locator("#recipient")).to_have_value("Other Recipient")
    expect(page.locator("#street")).to_have_value("Sample street")
    expect(total).to_have_value(str(taxed + 250))
    area.fill("zzq987missing")
    expect(total).to_have_value(str(taxed))
    expect(page.locator(".area-option")).to_have_count(0)
    expect(page.locator(".buy-bar button:visible").first).to_have_text("Choose area")
    fits()
    assert not errors, errors
    page.context.close()
    print(f"Passed mobile journey at {width}px")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        for width in (320, 390, 414):
            run(browser, width)
        browser.close()
